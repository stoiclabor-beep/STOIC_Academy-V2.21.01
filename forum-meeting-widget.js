/**
 * forum-meeting-widget.js
 * - Initiator: "Waiting for agreement" + tombol "Discard Meeting"
 * - Non-Initiator: tombol "Agree" & "Reject"
 * - Quorum 50%+1 tercapai -> "Commit a meeting" (Member) / ACC Card (Pembuat Forum) -> "Start the meeting"
 * - Discard Meeting tersedia sebelum meeting dimulai ('live')
 */
window.initForumMeetingSidebar = function initForumMeetingSidebar({
  supabase,
  forumId,
  forumCreatorId,
  currentUser,
  forumMembers
}) {
  const actionBtn = document.getElementById('forumMeetingActionBtn');
  const voteRow = document.getElementById('forumMeetingVoteRow');
  const agreeBtn = document.getElementById('forumMeetingAgreeBtn');
  const rejectBtn = document.getElementById('forumMeetingRejectBtn');
  const progressText = document.getElementById('forumMeetingQuorumText');
  const hostApprovalCard = document.getElementById('hostMeetingCommitCard');
  const discardBtn = document.getElementById('discardMeetingBtn');

  if (!actionBtn || !supabase || !forumId || !currentUser) return;

  if (window._activeForumMeetingChannel) {
    supabase.removeChannel(window._activeForumMeetingChannel);
    window._activeForumMeetingChannel = null;
  }

  const isForumCreator = String(currentUser.id) === String(forumCreatorId);
  const membersArray = Array.isArray(forumMembers) ? forumMembers : [];
  const totalVoters = Math.max(1, membersArray.length);
  const quorumRequired = Math.floor(totalVoters / 2) + 1; // Rumus 50% + 1

  let activeMeeting = null;
  let allVotes = [];

  async function refreshMeetingState() {
    const { data: meetings, error } = await supabase
      .from('forum_meetings')
      .select('*')
      .eq('forum_id', forumId)
      .in('status', ['voting', 'pending_host_acc', 'ready_to_start', 'live'])
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Error load forum_meetings:', error.message);
      return;
    }

    activeMeeting = meetings?.[0] || null;

    if (!activeMeeting) {
      allVotes = [];
      renderUI();
      return;
    }

    const { data: votes } = await supabase
      .from('forum_meeting_votes')
      .select('*')
      .eq('meeting_id', activeMeeting.id);

    allVotes = votes || [];
    const agreeCount = allVotes.filter(v => v.agreed === true).length;
    const rejectCount = allVotes.filter(v => v.agreed === false).length;

    // Evaluasi otomatis hasil voting saat status masih 'voting'
    if (activeMeeting.status === 'voting') {
      const maxAllowedRejects = activeMeeting.total_eligible_voters - activeMeeting.quorum_required;

      if (agreeCount >= activeMeeting.quorum_required) {
        const isInitiatedByCreator = String(activeMeeting.initiator_id) === String(forumCreatorId);
        const nextStatus = isInitiatedByCreator ? 'ready_to_start' : 'pending_host_acc';

        const { data: updated } = await supabase
          .from('forum_meetings')
          .update({ status: nextStatus })
          .eq('id', activeMeeting.id)
          .select()
          .single();

        if (updated) activeMeeting = updated;
      } else if (rejectCount > maxAllowedRejects) {
        // Kuorum 50%+1 mustahil tercapai karena mayoritas menolak
        await supabase
          .from('forum_meetings')
          .update({ status: 'rejected' })
          .eq('id', activeMeeting.id);

        activeMeeting = null;
        allVotes = [];
      }
    }

    renderUI();
  }

  function renderUI() {
    if (!actionBtn) return;

    // Reset tampilan sub-elemen
    actionBtn.style.display = 'block';
    if (voteRow) voteRow.style.display = 'none';
    if (hostApprovalCard) hostApprovalCard.style.display = 'none';
    if (discardBtn) discardBtn.style.display = 'none';

    // 1. BELUM ADA MEETING AKTIF
    if (!activeMeeting) {
      actionBtn.disabled = false;
      actionBtn.textContent = 'Initiate a meeting';
      if (progressText) {
        progressText.textContent = `Kuorum dibutuhkan: ${quorumRequired} dari ${totalVoters} partisipan (50%+1)`;
      }
      actionBtn.onclick = handleInitiateMeeting;
      return;
    }

    const isInitiator = String(activeMeeting.initiator_id) === String(currentUser.id);
    const myVote = allVotes.find(v => String(v.user_id) === String(currentUser.id));
    const agreeCount = allVotes.filter(v => v.agreed === true).length;
    const rejectCount = allVotes.filter(v => v.agreed === false).length;

    if (progressText) {
      progressText.textContent = `Agree: ${agreeCount}/${activeMeeting.quorum_required} (50%+1) • Reject: ${rejectCount}`;
    }

    // Tampilkan tombol Discard Meeting untuk Initiator atau Pembuat Forum sebelum status 'live'
    if ((isInitiator || isForumCreator) && activeMeeting.status !== 'live' && discardBtn) {
      discardBtn.style.display = 'block';
      discardBtn.disabled = false;
      discardBtn.textContent = 'Discard Meeting';
      discardBtn.onclick = handleDiscardMeeting;
    }

    // 2. MEETING SEDANG LIVE -> SEMUA BISA JOIN KE WAITING ROOM
    if (activeMeeting.status === 'live') {
      actionBtn.disabled = false;
      actionBtn.textContent = 'Join Live Meeting';
      actionBtn.onclick = () => {
        window.location.href = `meeting.html?id=${activeMeeting.id}`;
      };
      return;
    }

    // 3. SEDANG VOTING KUORUM
    if (activeMeeting.status === 'voting') {
      if (isInitiator) {
        actionBtn.disabled = true;
        actionBtn.textContent = 'Waiting for agreement';
      } else if (!myVote) {
        // Belum memilih -> sembunyikan tombol utama, tampilkan tombol Agree & Reject
        actionBtn.style.display = 'none';
        if (voteRow) {
          voteRow.style.display = 'flex';
          agreeBtn.disabled = false;
          rejectBtn.disabled = false;
          agreeBtn.onclick = () => handleCastVote(true);
          rejectBtn.onclick = () => handleCastVote(false);
        }
      } else {
        // Sudah memilih Agree atau Reject
        actionBtn.disabled = true;
        actionBtn.textContent = myVote.agreed
          ? 'Agreed ✓ (Waiting quorum)'
          : 'Rejected ✕ (Waiting quorum)';
      }
      return;
    }

    // 4. KUORUM TERCAPAI OLEH MEMBER -> MENUNGGU ACC PEMBUAT FORUM
    if (activeMeeting.status === 'pending_host_acc') {
      if (isForumCreator) {
        actionBtn.disabled = true;
        actionBtn.textContent = 'Reviewing Member Proposal...';
        if (hostApprovalCard) {
          hostApprovalCard.style.display = 'block';
          document.getElementById('hostAccMeetingBtn').onclick = () => handleHostDecision(true);
          document.getElementById('hostRejectMeetingBtn').onclick = () => handleHostDecision(false);
        }
      } else if (isInitiator) {
        actionBtn.disabled = false;
        actionBtn.textContent = 'Commit a meeting';
        actionBtn.onclick = () => {
          alert('Usulan meeting telah masuk ke sidebar Pembuat Forum. Menunggu persetujuan (ACC) Host.');
        };
      } else {
        actionBtn.disabled = true;
        actionBtn.textContent = 'Waiting for Forum Creator ACC';
      }
      return;
    }

    // 5. SIAP DIMULAI (BAIK INISIASI HOST MAUPUN SUDAH DI-ACC HOST)
    if (activeMeeting.status === 'ready_to_start') {
      if (isForumCreator) {
        actionBtn.disabled = false;
        actionBtn.textContent = 'Start the meeting';
        actionBtn.onclick = handleStartMeeting;
      } else {
        actionBtn.disabled = true;
        actionBtn.textContent = 'Ready — Waiting Host to Start';
      }
    }
  }

  async function handleInitiateMeeting() {
    actionBtn.disabled = true;
    actionBtn.textContent = 'Initiating...';

    const { data: created, error } = await supabase
      .from('forum_meetings')
      .insert({
        forum_id: forumId,
        title: `Forum Session — ${new Date().toLocaleDateString('id-ID')}`,
        initiator_id: currentUser.id,
        host_id: forumCreatorId,
        status: 'voting',
        total_eligible_voters: totalVoters,
        quorum_required: quorumRequired
      })
      .select()
      .single();

    if (error) {
      alert('Gagal menginisiasi meeting: ' + error.message);
      actionBtn.disabled = false;
      actionBtn.textContent = 'Initiate a meeting';
      return;
    }

    // Inisiator otomatis terhitung Agree (1 suara)
    await supabase.from('forum_meeting_votes').insert({
      meeting_id: created.id,
      user_id: currentUser.id,
      agreed: true
    });

    await refreshMeetingState();
  }

  async function handleCastVote(isAgreed) {
    if (!activeMeeting) return;
    if (agreeBtn) agreeBtn.disabled = true;
    if (rejectBtn) rejectBtn.disabled = true;

    await supabase.from('forum_meeting_votes').upsert({
      meeting_id: activeMeeting.id,
      user_id: currentUser.id,
      agreed: isAgreed
    }, { onConflict: 'meeting_id,user_id' });

    await refreshMeetingState();
  }

  async function handleDiscardMeeting() {
    if (!activeMeeting) return;
    if (!confirm('Batalkan dan hapus pengajuan meeting ini?')) return;

    if (discardBtn) {
      discardBtn.disabled = true;
      discardBtn.textContent = 'Discarding...';
    }

    await supabase
      .from('forum_meetings')
      .update({ status: 'discarded' })
      .eq('id', activeMeeting.id);

    await refreshMeetingState();
  }

  async function handleHostDecision(isAccepted) {
    if (!activeMeeting) return;
    const nextStatus = isAccepted ? 'ready_to_start' : 'rejected';
    await supabase
      .from('forum_meetings')
      .update({ status: nextStatus })
      .eq('id', activeMeeting.id);

    await refreshMeetingState();
  }

  async function handleStartMeeting() {
    if (!activeMeeting || !isForumCreator) return;
    actionBtn.disabled = true;

    await supabase
      .from('forum_meetings')
      .update({ status: 'live', started_at: new Date().toISOString() })
      .eq('id', activeMeeting.id);

    await supabase.from('meeting_participants').upsert({
      meeting_id: activeMeeting.id,
      user_id: currentUser.id,
      role: 'host',
      join_status: 'admitted',
      joined_at: new Date().toISOString()
    }, { onConflict: 'meeting_id,user_id' });

    window.location.href = `meeting.html?id=${activeMeeting.id}`;
  }

  window._activeForumMeetingChannel = supabase
    .channel(`forum-meeting-${forumId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_meetings', filter: `forum_id=eq.${forumId}` }, refreshMeetingState)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_meeting_votes' }, refreshMeetingState)
    .subscribe();

  refreshMeetingState();
};