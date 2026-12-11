document.addEventListener('DOMContentLoaded', async () => {
  const SUPABASE_URL = 'https://pkhvqhfjxthhrfdldrqq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_GeUb7P-jm3HSKijAl36ZeA_rPb_c9mZ';
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const params = new URLSearchParams(window.location.search);
  const meetingId = params.get('id');
  if (!meetingId) {
    window.location.replace('home.html');
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) {
    window.location.replace('home.html');
    return;
  }
  const user = session.user;

  const { data: meeting } = await supabase
    .from('forum_meetings')
    .select('*')
    .eq('id', meetingId)
    .single();

  if (!meeting || meeting.status === 'ended' || meeting.status === 'rejected') {
    alert('Sesi meeting ini sudah berakhir atau tidak tersedia.');
    window.location.replace('home.html');
    return;
  }

  document.getElementById('meetingRoomTitle').textContent = meeting.title;

  let localStream = null;
  let myRole = String(meeting.host_id) === String(user.id) ? 'host' : 'participant';
  let activeAttendanceLogId = null;
  let meetingJoined = false;
  let hostAwaySeconds = 0;
  let hostAwayInterval = null;
  const peers = {};

  // =========================================================================
  // 1. MASUK WAITING ROOM & REALTIME APPROVAL DARI HOST
  // =========================================================================
  async function requestEntry() {
    const initialStatus = myRole === 'host' ? 'admitted' : 'waiting';
    await supabase.from('meeting_participants').upsert({
      meeting_id: meetingId,
      user_id: user.id,
      role: myRole,
      join_status: initialStatus,
      joined_at: initialStatus === 'admitted' ? new Date().toISOString() : null
    }, { onConflict: 'meeting_id,user_id' });

    if (initialStatus === 'admitted') {
      enterMainRoom();
    }
  }

  async function enterMainRoom() {
    if (meetingJoined) return;
    meetingJoined = true;

    document.getElementById('waitingRoomOverlay').style.display = 'none';
    document.getElementById('meetingShell').style.display = 'grid';

    // Catat awal absensi (mm:ss tracking)
    const { data: attLog } = await supabase
      .from('meeting_attendance_logs')
      .insert({ meeting_id: meetingId, user_id: user.id, joined_at: new Date().toISOString() })
      .select()
      .single();
    if (attLog) activeAttendanceLogId = attLog.id;

    await initMediaAndWebRTC();
    startHostPresenceMonitor();
    refreshSidebarAndHostPanel();
  }

  // =========================================================================
  // 2. WEBRTC KAMERA & MIKROFON + SIGNALING VIA SUPABASE BROADCAST
  // =========================================================================
  const signalChannel = supabase.channel(`webrtc-room-${meetingId}`, {
    config: { broadcast: { self: false } }
  });

  async function initMediaAndWebRTC() {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      document.getElementById('localVideo').srcObject = localStream;
    } catch {
      localStream = new MediaStream();
    }

    signalChannel
      .on('broadcast', { event: 'rtc-signal' }, async ({ payload }) => {
        if (payload.to !== user.id) return;
        const fromId = payload.from;
        let pc = peers[fromId] || createPeerConnection(fromId);

        if (payload.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          if (payload.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            signalChannel.send({
              type: 'broadcast',
              event: 'rtc-signal',
              payload: { from: user.id, to: fromId, sdp: pc.localDescription }
            });
          }
        } else if (payload.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        }
      })
      .on('broadcast', { event: 'room-command' }, ({ payload }) => {
        if (payload.targetUserId !== user.id) return;
        if (payload.command === 'mute') {
          localStream?.getAudioTracks().forEach(t => (t.enabled = false));
          document.getElementById('toggleMicBtn').textContent = '🔇 Muted by Host';
          document.getElementById('toggleMicBtn').className = 'ctrl-btn is-off';
        } else if (payload.command === 'walk_out') {
          alert('Anda telah dikeluarkan (Walk Out) oleh Host dari meeting ini.');
          finalizeLeave(true);
        }
      })
      .on('broadcast', { event: 'group-chat-msg' }, ({ payload }) => {
        appendChatPopup(payload.senderName, payload.text);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          // Umumkan kehadiran ke peer lain untuk mulai koneksi WebRTC
          const { data: admittedList } = await supabase
            .from('meeting_participants')
            .select('user_id')
            .eq('meeting_id', meetingId)
            .eq('join_status', 'admitted');

          for (const p of admittedList || []) {
            if (p.user_id !== user.id) {
              const pc = createPeerConnection(p.user_id);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              signalChannel.send({
                type: 'broadcast',
                event: 'rtc-signal',
                payload: { from: user.id, to: p.user_id, sdp: pc.localDescription }
              });
            }
          }
        }
      });
  }

  function createPeerConnection(remoteUserId) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    peers[remoteUserId] = pc;

    localStream?.getTracks().forEach(track => pc.addTrack(track, localStream));

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        signalChannel.send({
          type: 'broadcast',
          event: 'rtc-signal',
          payload: { from: user.id, to: remoteUserId, candidate: ev.candidate }
        });
      }
    };

    pc.ontrack = (ev) => {
      let tile = document.getElementById(`tile-${remoteUserId}`);
      if (!tile) {
        tile = document.createElement('div');
        tile.id = `tile-${remoteUserId}`;
        tile.className = 'video-tile';
        tile.innerHTML = `<video autoplay playsinline></video><div class="tile-label">Participant</div>`;
        document.getElementById('cameraGridStage').appendChild(tile);
      }
      tile.querySelector('video').srcObject = ev.streams[0];
    };

    return pc;
  }

  // =========================================================================
  // 3. DETEKSI HOST TIDAK ON-CAM / TIDAK TERLIHAT > 5 MENIT -> AUTO CO-HOST
  // =========================================================================
  function startHostPresenceMonitor() {
    if (myRole !== 'host') return;
    const videoEl = document.getElementById('localVideo');
    const timerBadge = document.getElementById('camTimerBadge');
    let faceVisible = true;

    if (window.FaceDetection) {
      const fd = new window.FaceDetection({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}`
      });
      fd.setOptions({ model: 'short', minDetectionConfidence: 0.5 });
      fd.onResults((res) => {
        faceVisible = Boolean(res.detections && res.detections.length > 0);
      });

      setInterval(async () => {
        const videoTrack = localStream?.getVideoTracks()[0];
        if (videoTrack && videoTrack.enabled && videoEl.readyState >= 2) {
          await fd.send({ image: videoEl });
        } else {
          faceVisible = false;
        }
      }, 3000);
    }

    hostAwayInterval = setInterval(async () => {
      const videoTrack = localStream?.getVideoTracks()[0];
      const isCamActive = Boolean(videoTrack && videoTrack.enabled);

      if (!isCamActive || !faceVisible) {
        hostAwaySeconds += 1;
        const mm = String(Math.floor(hostAwaySeconds / 60)).padStart(2, '0');
        const ss = String(hostAwaySeconds % 60).padStart(2, '0');
        timerBadge.style.display = 'inline-block';
        timerBadge.textContent = `Cam Away: ${mm}:${ss}`;

        // 5 Menit = 300 detik -> Aktifkan hak akses Co-Host
        if (hostAwaySeconds === 300 && meeting.co_host_id) {
          await supabase
            .from('meeting_participants')
            .update({ role: 'host' })
            .eq('meeting_id', meetingId)
            .eq('user_id', meeting.co_host_id);
        }
      } else {
        hostAwaySeconds = 0;
        timerBadge.style.display = 'none';
      }
    }, 1000);
  }

  // =========================================================================
  // 4. HOST GOVERNANCE PANEL (WAITING ROOM, COMMITTEE, ABSENSI mm:ss, FEEDBACK)
  // =========================================================================
  async function refreshSidebarAndHostPanel() {
    const { data: rows } = await supabase
      .from('meeting_participants')
      .select('*, profiles:user_id(full_name, stoic_id)')
      .eq('meeting_id', meetingId);

    const allParts = rows || [];
    const me = allParts.find(p => String(p.user_id) === String(user.id));

    if (me) {
      if (me.join_status === 'kicked') {
        finalizeLeave(true);
        return;
      }
      if (me.join_status === 'admitted' && !meetingJoined) {
        enterMainRoom();
      }
      myRole = me.role;
      document.getElementById('myRoleBadge').textContent = myRole.toUpperCase();
      const hasHostPrivilege = myRole === 'host';
      document.getElementById('openHostPanelBtn').style.display = hasHostPrivilege ? 'inline-block' : 'none';
    }

    const admitted = allParts.filter(p => p.join_status === 'admitted');
    const waiting = allParts.filter(p => p.join_status === 'waiting');

    document.getElementById('participantCount').textContent = admitted.length;

    // Render Sidebar Participant List
    const pList = document.getElementById('participantsList');
    pList.innerHTML = admitted.map(p => {
      const name = p.profiles?.full_name || 'Member';
      const hostBtns = (myRole === 'host' && p.user_id !== user.id)
        ? `<div style="display:flex; gap:4px;">
             <button class="mini-action-btn" data-mute-uid="${p.user_id}">Mute</button>
             <button class="mini-action-btn is-kick" data-kick-uid="${p.user_id}">Walk Out</button>
           </div>`
        : '';
      return `
        <div class="participant-row">
          <div>
            <strong>${name}</strong>
            <div style="font-size:10.5px; color:#93c5fd;">${p.role.toUpperCase()}</div>
          </div>
          ${hostBtns}
        </div>
      `;
    }).join('');

    pList.querySelectorAll('[data-mute-uid]').forEach(btn => {
      btn.onclick = () => {
        signalChannel.send({
          type: 'broadcast',
          event: 'room-command',
          payload: { targetUserId: btn.dataset.muteUid, command: 'mute' }
        });
      };
    });

    pList.querySelectorAll('[data-kick-uid]').forEach(btn => {
      btn.onclick = async () => {
        const targetId = btn.dataset.kickUid;
        await supabase
          .from('meeting_participants')
          .update({ join_status: 'kicked', left_at: new Date().toISOString() })
          .eq('meeting_id', meetingId)
          .eq('user_id', targetId);

        signalChannel.send({
          type: 'broadcast',
          event: 'room-command',
          payload: { targetUserId: targetId, command: 'walk_out' }
        });
      };
    });

    // Render Host Panel: Waiting Queue
    const wList = document.getElementById('waitingQueueList');
    wList.innerHTML = waiting.length
      ? waiting.map(w => `
          <div class="participant-row">
            <span>${w.profiles?.full_name || 'User'}</span>
            <div style="display:flex; gap:6px;">
              <button class="mini-action-btn" data-acc-uid="${w.user_id}">ACC</button>
              <button class="mini-action-btn is-kick" data-rej-uid="${w.user_id}">Tolak</button>
            </div>
          </div>
        `).join('')
      : '<p class="muted-note">Tidak ada antrean peserta.</p>';

    wList.querySelectorAll('[data-acc-uid]').forEach(btn => {
      btn.onclick = async () => {
        await supabase
          .from('meeting_participants')
          .update({ join_status: 'admitted', joined_at: new Date().toISOString() })
          .eq('meeting_id', meetingId)
          .eq('user_id', btn.dataset.accUid);
      };
    });

    wList.querySelectorAll('[data-rej-uid]').forEach(btn => {
      btn.onclick = async () => {
        await supabase
          .from('meeting_participants')
          .update({ join_status: 'kicked' })
          .eq('meeting_id', meetingId)
          .eq('user_id', btn.dataset.rejUid);
      };
    });

    // Render Committee Management (Assign Co-Host / Notulist / Speaker)
    const cList = document.getElementById('committeeList');
    cList.innerHTML = admitted.map(p => `
      <div class="participant-row">
        <span>${p.profiles?.full_name || 'Member'}</span>
        <select class="mini-action-btn" data-role-uid="${p.user_id}" ${p.role === 'host' ? 'disabled' : ''}>
          <option value="participant" ${p.role === 'participant' ? 'selected' : ''}>Participant</option>
          <option value="co_host" ${p.role === 'co_host' ? 'selected' : ''}>Co-Host</option>
          <option value="notulist" ${p.role === 'notulist' ? 'selected' : ''}>Notulist</option>
          <option value="speaker" ${p.role === 'speaker' ? 'selected' : ''}>Speaker (Board)</option>
        </select>
      </div>
    `).join('');

    cList.querySelectorAll('[data-role-uid]').forEach(sel => {
      sel.onchange = async () => {
        const newRole = sel.value;
        const targetUid = sel.dataset.roleUid;
        await supabase
          .from('meeting_participants')
          .update({ role: newRole })
          .eq('meeting_id', meetingId)
          .eq('user_id', targetUid);

        if (newRole === 'co_host') {
          await supabase.from('forum_meetings').update({ co_host_id: targetUid }).eq('id', meetingId);
        } else if (newRole === 'speaker') {
          await supabase.from('forum_meetings').update({ active_speaker_id: targetUid }).eq('id', meetingId);
        }
      };
    });

    // Render Absensi (mm:ss)
    const { data: logs } = await supabase
      .from('meeting_attendance_logs')
      .select('*, profiles:user_id(full_name)')
      .eq('meeting_id', meetingId)
      .order('joined_at', { ascending: true });

    const attBody = document.getElementById('attendanceTableBody');
    attBody.innerHTML = (logs || []).map(l => {
      const start = new Date(l.joined_at);
      const end = l.left_at ? new Date(l.left_at) : new Date();
      const diffSec = Math.max(0, Math.floor((end - start) / 1000));
      const mm = String(Math.floor(diffSec / 60)).padStart(2, '0');
      const ss = String(diffSec % 60).padStart(2, '0');
      return `
        <tr>
          <td>${l.profiles?.full_name || 'Member'}</td>
          <td>${start.toLocaleTimeString('id-ID')}</td>
          <td>${l.left_at ? end.toLocaleTimeString('id-ID') : 'Masih di room'}</td>
          <td><strong>${mm}:${ss}</strong></td>
        </tr>
      `;
    }).join('');

    // Render Feedback dari Partisipan
    const { data: fbs } = await supabase
      .from('meeting_feedbacks')
      .select('*, profiles:user_id(full_name)')
      .eq('meeting_id', meetingId);

    document.getElementById('hostFeedbackList').innerHTML = (fbs || []).length
      ? fbs.map(f => `
          <div class="participant-row" style="flex-direction:column; align-items:flex-start;">
            <strong>${f.profiles?.full_name || 'Partisipan'} • Berkualitas: ${f.is_quality ? 'Ya' : 'Tidak'}</strong>
            <small>Mengapa: ${f.quality_reason}</small>
            <small style="color:#93c5fd;">Saran Host: ${f.improvement_suggestion}</small>
          </div>
        `).join('')
      : '<p class="muted-note">Belum ada feedback meeting notes yang masuk.</p>';
  }

  // =========================================================================
  // 5. NAVIGASI SIDEBAR, POPUP CHAT BAWAH, & MEETING NOTES FORM AKHIR
  // =========================================================================
  document.querySelectorAll('.mini-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mini-nav-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('.sidebar-pane').forEach(p => p.classList.toggle('is-active', p.id === btn.dataset.pane));
      if (btn.dataset.pane === 'pane-messenger') {
        document.getElementById('chatBottomPopup').style.display = 'none';
      }
    });
  });

  function appendChatPopup(sender, text) {
    const isMessengerOpen = document.getElementById('pane-messenger').classList.contains('is-active');
    const list = document.getElementById('groupChatList');
    const item = document.createElement('div');
    item.className = 'participant-row';
    item.style.flexDirection = 'column';
    item.style.alignItems = 'flex-start';
    item.innerHTML = `<strong style="font-size:11px; color:#93c5fd;">${sender}</strong><span>${text}</span>`;
    list.appendChild(item);

    if (!isMessengerOpen) {
      const pop = document.getElementById('chatBottomPopup');
      pop.textContent = `💬 ${sender}: ${text}`;
      pop.style.display = 'block';
      clearTimeout(pop._hideTimer);
      pop._hideTimer = setTimeout(() => { pop.style.display = 'none'; }, 4500);
    }
  }

  document.getElementById('groupChatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('groupChatInput');
    const text = inp.value.trim();
    if (!text) return;
    const senderName = user.user_metadata?.full_name || user.email.split('@')[0];
    appendChatPopup('Anda', text);
    signalChannel.send({
      type: 'broadcast',
      event: 'group-chat-msg',
      payload: { senderName, text }
    });
    inp.value = '';
  });

  // Switch ke Board Manager View
  document.getElementById('openBoardManagerBtn').addEventListener('click', () => {
    document.getElementById('cameraGridStage').style.display = 'none';
    document.getElementById('boardManagerStage').style.display = 'flex';
  });
  document.getElementById('backToCamerasBtn').addEventListener('click', () => {
    document.getElementById('boardManagerStage').style.display = 'none';
    document.getElementById('cameraGridStage').style.display = 'grid';
  });

  // Mic & Cam Toggles
  document.getElementById('toggleMicBtn').addEventListener('click', (e) => {
    const track = localStream?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    e.target.textContent = track.enabled ? '🎙️ Mic On' : '🔇 Mic Off';
    e.target.className = `ctrl-btn ${track.enabled ? 'is-on' : 'is-off'}`;
  });

  document.getElementById('toggleCamBtn').addEventListener('click', (e) => {
    const track = localStream?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    e.target.textContent = track.enabled ? '📷 Cam On' : '🚫 Cam Off';
    e.target.className = `ctrl-btn ${track.enabled ? 'is-on' : 'is-off'}`;
  });

  // Host Panel Modal & Sub-tabs
  document.getElementById('openHostPanelBtn').addEventListener('click', () => {
    document.getElementById('hostPanelModal').style.display = 'flex';
    refreshSidebarAndHostPanel();
  });
  document.getElementById('closeHostPanelBtn').addEventListener('click', () => {
    document.getElementById('hostPanelModal').style.display = 'none';
  });
  document.querySelectorAll('.host-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.host-tab').forEach(b => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('.host-tab-pane').forEach(p => p.classList.toggle('is-active', p.id === btn.dataset.htab));
    });
  });

  // Leave Meeting -> Munculkan Form Meeting Notes (Feedback)
  document.getElementById('leaveMeetingBtn').addEventListener('click', () => {
    document.getElementById('meetingNotesModal').style.display = 'flex';
  });

  document.querySelectorAll('input[name="isQuality"]').forEach(radio => {
    radio.addEventListener('change', () => {
      document.getElementById('whyQualityGroup').style.display = 'block';
    });
  });

  document.getElementById('meetingNotesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const isQuality = document.querySelector('input[name="isQuality"]:checked')?.value === 'yes';
    const qualityReason = document.getElementById('qualityReasonInput').value.trim();
    const improvementSuggestion = document.getElementById('improvementInput').value.trim();

    await supabase.from('meeting_feedbacks').upsert({
      meeting_id: meetingId,
      user_id: user.id,
      is_quality: isQuality,
      quality_reason: qualityReason,
      improvement_suggestion: improvementSuggestion
    }, { onConflict: 'meeting_id,user_id' });

    await finalizeLeave(false);
  });

  async function finalizeLeave(forced = false) {
    clearInterval(hostAwayInterval);
    localStream?.getTracks().forEach(t => t.stop());

    const nowIso = new Date().toISOString();
    if (activeAttendanceLogId) {
      await supabase
        .from('meeting_attendance_logs')
        .update({ left_at: nowIso })
        .eq('id', activeAttendanceLogId);
    }

    if (!forced) {
      await supabase
        .from('meeting_participants')
        .update({ join_status: 'left', left_at: nowIso })
        .eq('meeting_id', meetingId)
        .eq('user_id', user.id);
    }

    if (myRole === 'host') {
      await supabase
        .from('forum_meetings')
        .update({ status: 'ended', ended_at: nowIso })
        .eq('id', meetingId);
    }

    window.location.replace('home.html');
  }

  // Subscribe perubahan realtime partisipan
  supabase.channel(`meeting-db-${meetingId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meeting_participants', filter: `meeting_id=eq.${meetingId}` }, refreshSidebarAndHostPanel)
    .subscribe();

  await requestEntry();
});