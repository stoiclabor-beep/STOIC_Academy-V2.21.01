document.addEventListener('DOMContentLoaded', async () => {
  const SUPABASE_URL = 'https://pkhvqhfjxthhrfdldrqq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_GeUb7P-jm3HSKijAl36ZeA_rPb_c9mZ';
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const guardScreen = document.getElementById('memberGuardScreen');
  const memberShell = document.getElementById('memberShell');
  const toastEl = document.getElementById('memberToast');

  const showToast = (msg, isError = false) => {
    toastEl.textContent = msg;
    toastEl.className = `topbar-toast ${isError ? 'is-error' : 'is-visible'}`;
    setTimeout(() => {
      toastEl.className = 'topbar-toast';
    }, 3800);
  };

  // =========================================================================
  // 1. CEK SESI LOGIN MEMBER (BLOKIR ADMIN/COUNCIL KE ADMIN PANEL)
  // =========================================================================
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || !session.user) {
    window.location.replace('home.html');
    return;
  }

  const user = session.user;
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  // Jika akun Admin / Council, langsung arahkan ke Admin Panel
  if (profile?.role === 'admin' || profile?.classification === 'council') {
    window.location.replace('admin.html');
    return;
  }

  const fullName = profile?.full_name || user.user_metadata?.full_name || user.email.split('@')[0];
  const institution = profile?.company_name || profile?.institution || 'Affiliated Research School';
  const rankTitle = profile?.rank_title || 'Initiate Member';
  const meritPoints = profile?.merit_points || 0;
  const isAdmin = profile?.role === 'admin';

  document.getElementById('memberNameDisplay').textContent = fullName;
  document.getElementById('memberRankDisplay').textContent = `${rankTitle} • ${meritPoints} PTS`;
  document.getElementById('memberInstDisplay').textContent = institution.toUpperCase();
  document.getElementById('statMyPoints').textContent = meritPoints.toLocaleString();
  document.getElementById('statMyRankSub').textContent = rankTitle;

  guardScreen.style.display = 'none';
  memberShell.style.display = 'grid';

  const communityTabBtn = document.getElementById('tabCommunityProgramBtn');
  if (isAdmin && communityTabBtn) {
    communityTabBtn.style.display = 'inline-block';
    initAdminContentManager();
  }

  // =========================================================================
  // 2. NAVIGASI TAB SIDEBAR
  // =========================================================================
  const navTabs = document.querySelectorAll('.nav-tab');
  const sections = document.querySelectorAll('.admin-panel-section');
  const pageTitle = document.getElementById('memberPageTitle');

  function activateSidebarTab(targetId) {
    navTabs.forEach((t) => {
      t.classList.toggle('is-active', t.dataset.target === targetId);
    });
    sections.forEach((s) => {
      s.classList.toggle('is-active', s.id === targetId);
    });
    const activeTab = Array.from(navTabs).find(t => t.dataset.target === targetId);
    if (activeTab) {
      pageTitle.textContent = activeTab.textContent.replace(/^\d+\s*/, '');
    }
  }

  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => activateSidebarTab(tab.dataset.target));
  });

  // =========================================================================
  // 3. VISUAL ARTICLE JSON GENERATOR ENGINE
  // =========================================================================
  const sectionsBuilderList = document.getElementById('jsonSectionsBuilderList');
  const addJsonSectionBtn = document.getElementById('addJsonSectionBtn');
  const downloadBuiltJsonBtn = document.getElementById('downloadBuiltJsonBtn');

  function createSectionBlock(defaultHeading = '') {
    const wrapper = document.createElement('div');
    wrapper.className = 'json-builder-section';
    wrapper.style.cssText = 'padding:12px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; gap:8px;';

    wrapper.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:0.78rem; color:#93c5fd; font-weight:600;">ARTICLE SECTION</span>
        <button type="button" class="danger-mini-btn remove-sec-btn">Remove</button>
      </div>
      <input type="text" class="sec-heading-input" placeholder="Heading Bagian (e.g. 1. Pendahuluan & Latar Belakang)" value="${defaultHeading}">
      <textarea class="sec-paras-input" rows="3" placeholder="Isi paragraf (pisahkan antar paragraf dengan menekan Enter / baris baru)..."></textarea>
      <input type="text" class="sec-quote-input" placeholder="Highlight Quote / Kutipan Penting (Opsional)">
      <textarea class="sec-bullets-input" rows="2" placeholder="Poin-poin / Bullet list (Opsional, 1 baris = 1 poin)..."></textarea>
    `;

    wrapper.querySelector('.remove-sec-btn').addEventListener('click', () => {
      if (sectionsBuilderList.children.length > 1) {
        wrapper.remove();
      } else {
        showToast('Minimal harus ada 1 section di dalam artikel.', true);
      }
    });

    sectionsBuilderList.appendChild(wrapper);
  }

  if (sectionsBuilderList) {
    createSectionBlock('1. Pendahuluan');
  }

  if (addJsonSectionBtn) {
    addJsonSectionBtn.addEventListener('click', () => {
      const nextNum = sectionsBuilderList.children.length + 1;
      createSectionBlock(`${nextNum}. Sub-bab Baru`);
    });
  }

  function buildArticleJsonObject() {
    const title = document.getElementById('cPubTitle').value.trim() || 'Untitled Article';
    const subtitle = document.getElementById('jsonMetaSubtitle').value.trim();
    const author = document.getElementById('cPubAuthor').value.trim() || fullName;
    const rawTags = document.getElementById('jsonMetaTags').value.trim();
    const tags = rawTags
      ? rawTags.split(',').map(t => t.trim().toUpperCase()).filter(Boolean)
      : ['STOIC', 'INQUIRY'];

    const sectionBlocks = Array.from(sectionsBuilderList.querySelectorAll('.json-builder-section'));
    const sections = sectionBlocks.map(block => {
      const heading = block.querySelector('.sec-heading-input').value.trim();
      const paragraphs = block.querySelector('.sec-paras-input').value
        .split('\n')
        .map(p => p.trim())
        .filter(Boolean);
      const quote = block.querySelector('.sec-quote-input').value.trim();
      const bullets = block.querySelector('.sec-bullets-input').value
        .split('\n')
        .map(b => b.trim())
        .filter(Boolean);

      const secObj = {};
      if (heading) secObj.heading = heading;
      if (paragraphs.length) secObj.paragraphs = paragraphs;
      if (quote) secObj.quote = quote;
      if (bullets.length) secObj.bullets = bullets;
      return secObj;
    }).filter(s => Object.keys(s).length > 0);

    const wordCount = JSON.stringify(sections).split(/\s+/).length;
    const estMinutes = Math.max(1, Math.ceil(wordCount / 180));

    return {
      title,
      subtitle,
      author,
      institution,
      date: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
      read_time: `${estMinutes} min read`,
      tags,
      sections
    };
  }

  if (downloadBuiltJsonBtn) {
    downloadBuiltJsonBtn.addEventListener('click', () => {
      const builtObj = buildArticleJsonObject();
      if (!builtObj.sections.length) {
        showToast('Isi minimal satu paragraf di builder sebelum export .json.', true);
        return;
      }
      const blob = new Blob([JSON.stringify(builtObj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${builtObj.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // =========================================================================
  // 4. DATA CACHE & SWITCHER TAB 04 COMMITS
  // =========================================================================
  let allProjects = [];
  let allPublications = [];
  let currentCommitType = 'project';
  const isTrackType = (t) => ['project', 'program', 'contingent'].includes(t);
  let allProfilesCache = [];
  let connectedUserIds = new Set();
  let registeredAffiliations = [];
  let selectedCandidateResearchers = [];

  const typeButtons = document.querySelectorAll('.type-pill-btn');
  const actionModeSelect = document.getElementById('commitActionMode');
  const existingTargetGroup = document.getElementById('existingTargetGroup');
  const targetRecordSelect = document.getElementById('commitTargetRecord');
  const fieldsForProject = document.getElementById('fieldsForProject');
  const fieldsForPublication = document.getElementById('fieldsForPublication');
  const fieldsForCommunity = document.getElementById('fieldsForCommunity');
  const cPubCategoryGroup = document.getElementById('cPubCategoryGroup');
  const cProjProgress = document.getElementById('cProjProgress');
  const cProjProgressVal = document.getElementById('cProjProgressVal');
  const commPhotosInput = document.getElementById('cCommPhotos');
  const commPhotoNote = document.getElementById('cCommPhotoNote');

  cProjProgress.addEventListener('input', () => {
    cProjProgressVal.textContent = `${cProjProgress.value}%`;
  });

  if (commPhotosInput) {
    commPhotosInput.addEventListener('change', () => {
      if (commPhotosInput.files.length > 3) {
        showToast('Maksimal hanya boleh 3 foto dokumentasi!', true);
        commPhotosInput.value = '';
        commPhotoNote.textContent = 'Maksimal 3 foto. Silakan pilih ulang.';
        commPhotoNote.style.color = '#fca5a5';
      } else {
        commPhotoNote.textContent = `${commPhotosInput.files.length} foto siap diunggah.`;
        commPhotoNote.style.color = '#86efac';
      }
    });
  }

  function populateExistingDropdown() {
    if (isTrackType(currentCommitType)) {
      const filtered = allProjects.filter(p => (p.entry_type || 'project') === currentCommitType);
      targetRecordSelect.innerHTML = filtered.length
        ? filtered.map(p => `<option value="${p.id}">${p.title}</option>`).join('')
        : `<option value="">No existing ${currentCommitType}s found</option>`;
    } else if (currentCommitType === 'paper') {
      const papers = allPublications.filter(p => p.category === 'Research Paper');
      targetRecordSelect.innerHTML = papers.length
        ? papers.map(p => `<option value="${p.id}">${p.title}</option>`).join('')
        : '<option value="">No existing papers found</option>';
    } else {
      const articles = allPublications.filter(p => p.category !== 'Research Paper');
      targetRecordSelect.innerHTML = articles.length
        ? articles.map(p => `<option value="${p.id}">${p.title}</option>`).join('')
        : '<option value="">No existing articles found</option>';
    }
    prefillExistingItem();
  }

  function formatLocationAsMapsLink(baseLocation, explicitMapsUrl = '') {
    const raw = String(baseLocation || '').trim();
    const urlMatch = raw.match(/(https?:\/\/[^\s)]+)/);
    const mapsUrl = explicitMapsUrl || (urlMatch ? urlMatch[0] : '');
    const labelText = urlMatch
      ? raw.replace(urlMatch[0], '').replace(/[()]/g, '').trim()
      : raw;

    if (!mapsUrl) {
      return labelText || '-';
    }

    const displayLabel = labelText || 'Lihat Lokasi di Google Maps';
    return `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#93c5fd; text-decoration:underline;">📍 ${displayLabel} ↗</a>`;
  }

  function prefillExistingItem() {
    if (actionModeSelect.value !== 'update') return;
    const selectedId = targetRecordSelect.value;
    if (!selectedId) return;

    if (isTrackType(currentCommitType)) {
      const pr = allProjects.find(x => String(x.id) === String(selectedId));
      if (!pr) return;

      document.getElementById('cProjTitle').value = pr.title || '';
      document.getElementById('cProjTag').value = (pr.tag || 'WASTE MANAGEMENT').toUpperCase();
      document.getElementById('cProjStatus').value = pr.status || 'In Progress';
      document.getElementById('cProjResearchers').value = pr.researchers || fullName;
      document.getElementById('cProjReadme').value = pr.readme_summary || '';
      const estInput = document.getElementById('cProjEst');
      if (estInput) {
        estInput.value = /^\d{4}-\d{2}-\d{2}$/.test(pr.est_completion || '') ? pr.est_completion : '';
      }
      const numericFunding = String(pr.funding_need || '').replace(/[^0-9]/g, '');
      document.getElementById('cProjFunding').value = numericFunding || '';

      const rawBase = pr.base_location || '';
      const urlMatch = rawBase.match(/(https?:\/\/[^\s)]+)/);
      const resolvedMapsUrl = pr.maps_url || (urlMatch ? urlMatch[0] : '');

      document.getElementById('cProjBase').value = urlMatch
        ? rawBase.replace(urlMatch[0], '').replace(/[()]/g, '').trim()
        : rawBase;

      if (document.getElementById('cProjMapsUrl')) {
        document.getElementById('cProjMapsUrl').value = resolvedMapsUrl;
      }
      syncMapsPreviewLink(resolvedMapsUrl);

      document.getElementById('cProjAffiliations').value = pr.affiliations || '';
      cProjProgress.value = pr.progress ?? 50;
      cProjProgressVal.textContent = `${pr.progress ?? 50}%`;
    } else {
      const pub = allPublications.find(x => String(x.id) === String(selectedId));
      if (!pub) return;
      document.getElementById('cPubTitle').value = pub.title || '';
      document.getElementById('cPubAuthor').value = pub.author_name || fullName;
      document.getElementById('cPubSummary').value = pub.summary || '';
      if (currentCommitType === 'article' && pub.category) {
        document.getElementById('cPubCategory').value = pub.category;
      }
    }
  }
  function syncMapsPreviewLink(mapsUrl, customLabel = 'Buka Lokasi di Google Maps ↗') {
    const mapsInput = document.getElementById('cProjMapsUrl');
    if (!mapsInput) return;

    let previewLink = document.getElementById('cProjMapsPreviewLink');
    const cleanUrl = String(mapsUrl || '').trim();

    if (!cleanUrl) {
      if (previewLink) previewLink.remove();
      return;
    }

    if (!previewLink) {
      previewLink = document.createElement('a');
      previewLink.id = 'cProjMapsPreviewLink';
      previewLink.target = '_blank';
      previewLink.rel = 'noopener noreferrer';
      previewLink.style.cssText = 'display:inline-block; margin-top:6px; font-size:12px; color:#93c5fd; text-decoration:underline;';
      mapsInput.parentNode.appendChild(previewLink);
    }

    previewLink.href = cleanUrl;
    previewLink.textContent = customLabel;
  }
  

  function switchCommitType(type, mode = 'new', recordId = null) {
    currentCommitType = type;
    typeButtons.forEach(btn => btn.classList.toggle('is-active', btn.dataset.ctype === type));

    const paperPdfGroup = document.getElementById('paperPdfUploadGroup');
    const articleJsonGroup = document.getElementById('articleJsonUploadGroup');
    const actionModeGroup = actionModeSelect.closest('.form-row-2');
    const reasonGroup = document.getElementById('commitReason').closest('.form-group');
    const reasonInput = document.getElementById('commitReason');
    const submitBtn = document.getElementById('submitCommitUploadBtn');

    fieldsForProject.style.display = 'none';
    fieldsForPublication.style.display = 'none';
    if (fieldsForCommunity) fieldsForCommunity.style.display = 'none';

    if (type === 'community') {
      if (fieldsForCommunity) fieldsForCommunity.style.display = 'block';
      if (actionModeGroup) actionModeGroup.style.display = 'none';
      if (reasonGroup) reasonGroup.style.display = 'none';
      reasonInput.required = false;
      submitBtn.textContent = 'Publish Program Masyarakat';
      return;
    }

    if (actionModeGroup) actionModeGroup.style.display = 'grid';
    if (reasonGroup) reasonGroup.style.display = 'block';
    reasonInput.required = true;
    submitBtn.textContent = isAdmin ? 'Publish / Update Directly (Admin)' : 'Upload & Send Commit to Council';

    if (isTrackType(type)) {
      fieldsForProject.style.display = 'block';
      document.getElementById('cProjResearchers').value = fullName;
      const titleLabel = document.querySelector('label[for="cProjTitle"]');
      if (titleLabel) {
        titleLabel.textContent = type === 'program' ? 'Program Title' : type === 'contingent' ? 'Contingent Title' : 'Project Title';
      }
      const govFields = document.getElementById('leaderGovernanceFields');
      if (govFields) govFields.style.display = mode === 'new' ? 'flex' : 'none';
    } else {
      fieldsForPublication.style.display = 'block';
      document.getElementById('cPubAuthor').value = fullName;
      cPubCategoryGroup.style.display = type === 'article' ? 'block' : 'none';
      if (paperPdfGroup) paperPdfGroup.style.display = type === 'paper' ? 'block' : 'none';
      if (articleJsonGroup) articleJsonGroup.style.display = type === 'article' ? 'block' : 'none';
    }

    actionModeSelect.value = mode;
    existingTargetGroup.style.display = mode === 'update' ? 'block' : 'none';
    populateExistingDropdown();

    if (mode === 'update' && recordId) {
      targetRecordSelect.value = recordId;
      prefillExistingItem();
    }
  }

  typeButtons.forEach(btn => {
    btn.addEventListener('click', () => switchCommitType(btn.dataset.ctype, actionModeSelect.value));
  });

  actionModeSelect.addEventListener('change', () => {
    const isUpdate = actionModeSelect.value === 'update';
    existingTargetGroup.style.display = isUpdate ? 'block' : 'none';
    if (isUpdate) populateExistingDropdown();
  });

  targetRecordSelect.addEventListener('change', prefillExistingItem);

  document.getElementById('jumpToNewProjectBtn').addEventListener('click', () => {
    window.location.href = 'commit.html';
  });
  document.getElementById('jumpToNewPaperBtn').addEventListener('click', () => {
    activateSidebarTab('tab-my-commits');
    switchCommitType('paper', 'new');
  });
  document.getElementById('jumpToNewArticleBtn').addEventListener('click', () => {
    activateSidebarTab('tab-my-commits');
    switchCommitType('article', 'new');
  });

  // =========================================================================
  // 5. LOAD DATA MEMBER (MY PROJECTS, PAPERS, ARTICLES, & COMMIT HISTORY)
  // =========================================================================
  async function loadMemberWorkspace() {
    const [{ data: profRows }, { data: connRows }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, stoic_id, institution').order('full_name', { ascending: true }),
      supabase.from('user_connections').select('*').eq('status', 'accepted').or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    ]);
    allProfilesCache = profRows || [];
    connectedUserIds = new Set(
      (connRows || []).map(c => c.requester_id === user.id ? c.addressee_id : c.requester_id)
    );
    // Load Afiliasi / Mitra terdaftar dari tabel affiliated_companies (sama persis dengan Admin Panel)
    const { data: affCompanies, error: affErr } = await supabase
      .from('affiliated_companies')
      .select('id, company_name, relation_category, sector')
      .in('relation_category', ['sponsorship', 'supportship', 'fellowship'])
      .order('company_name', { ascending: true });

    if (affErr) {
      console.warn('[Afiliasi Debug] Error affiliated_companies:', affErr.message);
    }

    const affSelect = document.getElementById('cProjAffiliations');
    if (affSelect) {
      if (affCompanies && affCompanies.length > 0) {
        affSelect.innerHTML = '<option value="">-- Pilih Mitra / Sponsor Terdaftar --</option>' +
          affCompanies.map(c => {
            const catLabel = (c.relation_category || 'sponsorship').toUpperCase();
            return `<option value="${c.company_name}">[${catLabel}] ${c.company_name}</option>`;
          }).join('');
      } else {
        affSelect.innerHTML = '<option value="">Belum ada Mitra Afiliasi terdaftar</option>';
      }
    }
    // Bind Map Picker Modal (sekali saja)
    // Buka Google Maps langsung di tab baru untuk pilih/salin tautan lokasi
    const openMapBtn = document.getElementById('openMapPickerBtn');
    if (openMapBtn && !openMapBtn.dataset.bound) {
      openMapBtn.dataset.bound = '1';
      openMapBtn.addEventListener('click', () => {
        const baseQuery = document.getElementById('cProjBase')?.value.trim();
        const targetUrl = baseQuery
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(baseQuery)}`
          : 'https://www.google.com/maps';
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
        showToast('Silakan pilih lokasi di Google Maps, lalu salin (Copy Link) dan tempel ke kolom URL Maps.');
      });
    }
    const mapsUrlInput = document.getElementById('cProjMapsUrl');
    if (mapsUrlInput && !mapsUrlInput.dataset.bound) {
      mapsUrlInput.dataset.bound = '1';
      mapsUrlInput.addEventListener('input', () => {
        syncMapsPreviewLink(mapsUrlInput.value);
      });
    }
    selectedCandidateResearchers = [{ id: user.id, full_name: fullName }];
    const rSearch = document.getElementById('cProjResearchersSearch');
    const rDrop = document.getElementById('cProjResearchersDropdown');
    const rChips = document.getElementById('cProjResearchersChips');
    const rHidden = document.getElementById('cProjResearchers');

    window.syncResearchersList = function() {
      if (rHidden) rHidden.value = selectedCandidateResearchers.map(x => x.full_name).join(', ');
      if (!rChips) return;

      rChips.innerHTML = selectedCandidateResearchers.map(r => `
        <span style="background:rgba(147,197,253,0.14); border:1px solid rgba(147,197,253,0.3); color:#e2e8f0; padding:4px 10px; border-radius:999px; font-size:12px; display:inline-flex; align-items:center; gap:6px;">
          ${r.full_name}
          ${r.id !== user.id ? `<button type="button" data-rm-r="${r.id}" style="background:none; border:none; color:#fca5a5; cursor:pointer;">✕</button>` : ''}
        </span>
      `).join('');

      rChips.querySelectorAll('[data-rm-r]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedCandidateResearchers = selectedCandidateResearchers.filter(x => x.id !== btn.dataset.rmR);
          window.syncResearchersList();
        });
      });
    };

    if (rSearch && !rSearch.dataset.bound) {
      rSearch.dataset.bound = '1';
      rSearch.addEventListener('input', () => {
        const q = rSearch.value.toLowerCase().trim();
        if (!q) { rDrop.style.display = 'none'; return; }

        const matches = allProfilesCache.filter(u =>
          (u.id === user.id || connectedUserIds.has(u.id)) &&
          ((u.full_name || '').toLowerCase().includes(q) || (u.stoic_id || '').toLowerCase().includes(q))
        ).slice(0, 6);

        rDrop.innerHTML = matches.length
          ? matches.map(u => {
              const alreadyAdded = selectedCandidateResearchers.some(sr => sr.id === u.id);
              return `
                <div data-add-r="${u.id}" style="padding:8px 12px; cursor:${alreadyAdded ? 'default' : 'pointer'}; font-size:12.5px; border-bottom:1px solid rgba(255,255,255,0.06); display:flex; justify-content:space-between; align-items:center; opacity:${alreadyAdded ? '0.6' : '1'};">
                  <span>${u.full_name} <small style="color:#94a3b8;">(${u.stoic_id || 'Connected'})</small></span>
                  <small style="color:${alreadyAdded ? '#86efac' : '#93c5fd'};">${alreadyAdded ? '✓ Terpilih' : '+ Pilih'}</small>
                </div>
              `;
            }).join('')
          : `<div style="padding:8px 12px; font-size:12px; color:#fca5a5;">Tidak ditemukan di daftar Connected People Anda.</div>`;
        rDrop.style.display = 'block';

        rDrop.querySelectorAll('[data-add-r]').forEach(row => {
          row.addEventListener('click', () => {
            const picked = allProfilesCache.find(u => u.id === row.dataset.addR);
            if (picked && !selectedCandidateResearchers.some(sr => sr.id === picked.id)) {
              selectedCandidateResearchers.push({ id: picked.id, full_name: picked.full_name });
              window.syncResearchersList();
            }
            rSearch.value = '';
            rDrop.style.display = 'none';
          });
        });
      });

      document.addEventListener('click', (ev) => {
        if (!rSearch.contains(ev.target) && !rDrop.contains(ev.target)) {
          rDrop.style.display = 'none';
        }
      });
    }
    window.syncResearchersList();

    const leaderSel = document.getElementById('cProjCandidateLeader');
    if (leaderSel) {
      let opts = `<option value="${user.id}">${fullName} (Diri Sendiri)</option>`;
      allProfilesCache.filter(p => connectedUserIds.has(p.id)).forEach(p => {
        opts += `<option value="${p.id}">${p.full_name} (${p.stoic_id || 'Connected'})</option>`;
      });
      leaderSel.innerHTML = opts;
    }
    const cleanName = fullName.toLowerCase().trim();

    const { data: projectsData } = await supabase
      .from('projects')
      .select('*')
      .order('updated_at', { ascending: false });

    // Ambil juga daftar project_id tempat user terdaftar resmi di project_members
    const { data: myMemberships } = await supabase
      .from('project_members')
      .select('project_id, member_role')
      .eq('user_id', user.id);

    const memberRoleMap = new Map(
      (myMemberships || []).map(m => [String(m.project_id), m.member_role])
    );

    allProjects = projectsData || [];
    const myProjects = allProjects.filter(pr =>
      String(pr.creator_id || '') === String(user.id) ||
      memberRoleMap.has(String(pr.id)) ||
      String(pr.leader_id || '') === String(user.id) ||
      (pr.researchers || '').toLowerCase().includes(cleanName)
    );

    document.getElementById('statMyProjects').textContent = myProjects.length;
    renderMyProjects(myProjects, memberRoleMap);

    const { data: pubsData } = await supabase
      .from('publications')
      .select('*')
      .order('created_at', { ascending: false });

    allPublications = pubsData || [];
    const myPubs = allPublications.filter(pub =>
      (pub.author_name || '').toLowerCase().includes(cleanName)
    );

    const myPapers = myPubs.filter(p => p.category === 'Research Paper');
    const myArticles = myPubs.filter(p => p.category !== 'Research Paper');

    document.getElementById('statMyPapers').textContent = myPapers.length;
    document.getElementById('statMyArticles').textContent = myArticles.length;

    renderPubList('myPapersList', myPapers, 'paper', 'No research papers listed under your name yet.');
    renderPubList('myArticlesList', myArticles, 'article', 'No editorial articles or briefs listed under your name yet.');

    const { data: commitsData } = await supabase
      .from('project_commits')
      .select('*')
      .ilike('submitted_by', user.email)
      .order('created_at', { ascending: false });

    renderMyCommits(commitsData || []);
    switchCommitType(currentCommitType, actionModeSelect.value);
  }

  function renderMyProjects(list, memberRoleMap = new Map()) {
    const container = document.getElementById('myProjectsList');
    if (!list.length) {
      container.innerHTML = `<p class="empty-note">Belum ada proyek yang mencantumkan nama <strong>${fullName}</strong>. Gunakan tab <strong>04 Commits &amp; Upload</strong> untuk mengajukan proyek baru atau revisi.</p>`;
      return;
    }

    container.innerHTML = list.map(pr => {
      const role = memberRoleMap.get(String(pr.id)) || (String(pr.leader_id || '') === String(user.id) ? 'leader' : 'member');
      const roleBadge = role === 'leader'
        ? `<span class="gov-role-badge is-leader">LEADER</span>`
        : `<span class="gov-role-badge">${role.toUpperCase()}</span>`;

      const isInQueue = pr.approval_stage === 'inprocess' || pr.status === 'In Queue';
      const resendBtn = (isInQueue && String(pr.creator_id) === String(user.id))
        ? `<button type="button" class="gov-btn-sm is-accept" data-resend-inv="${pr.id}">↻ Resend Invitation to Existing Person</button>`
        : '';

      return `
        <div class="list-item-card" style="flex-direction: column; align-items: stretch; gap: 10px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
            <div>
              <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
                <span class="badge-pill">${pr.tag || pr.domain || (pr.entry_type || 'RESEARCH').toUpperCase()} • ${pr.status} (${pr.progress ?? 0}%)</span>
                ${roleBadge}
              </div>
              <h4 style="margin: 4px 0; font-size: 1.05rem; color: #f8fafc;">${pr.title}</h4>
              <small>Ketua: ${pr.leader_name || 'Belum ditetapkan'} • Peneliti: ${pr.researchers || '-'} • Estimasi: ${pr.est_completion || '-'}</small>
              <div style="margin-top: 4px; font-size: 12px; color: #cbd5e1;">
                Lokasi: ${formatLocationAsMapsLink(pr.base_location, pr.maps_url)}
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${resendBtn}
              <button type="button" class="gov-btn-sm" data-gov-proj="${pr.id}" data-gov-title="${(pr.title || '').replace(/"/g, '&quot;')}">Manage Team &amp; Leader</button>
              <button type="button" class="save-row-btn" data-revise-proj="${pr.id}">Propose Update</button>
            </div>
          </div>
          <p style="margin:0; font-size:0.86rem; color:#94a3b8;">${pr.readme_summary || pr.summary || ''}</p>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-resend-inv]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const projId = btn.dataset.resendInv;
        const proj = list.find(x => String(x.id) === String(projId));
        if (!proj) return;
        btn.disabled = true;
        btn.textContent = 'Mengirim Ulang...';

        const { data: pendingInvs } = await supabase
          .from('project_invitations')
          .select('*')
          .eq('project_id', projId)
          .neq('status', 'accepted');

        if (!pendingInvs || pendingInvs.length === 0) {
          showToast('Semua kandidat sudah ACC!');
          btn.disabled = false;
          btn.textContent = '↻ Resend Invitation to Existing Person';
          return;
        }

        const typeLabel = (proj.entry_type || 'project').toUpperCase();
        for (const inv of pendingInvs) {
          await supabase.from('project_invitations').update({ status: 'pending', reject_reason: null }).eq('id', inv.id);
          const dmBody = inv.proposed_role === 'leader'
            ? `[GOV_LEADER_NOM|PROJ:${proj.id}|INV:${inv.id}|TYPE:${typeLabel}|TITLE:${proj.title}|FROM:${fullName}]\n[RESEND] Setelah diskusi, ${fullName} mengirim ulang pencalonan Ketua untuk "${proj.title}". Setuju memimpin?`
            : `[GOV_MEMBER_INVITE|PROJ:${proj.id}|INV:${inv.id}|TYPE:${typeLabel}|TITLE:${proj.title}|LEADER:${proj.candidate_leader_name || fullName}]\n[RESEND] Setelah diskusi, ${fullName} mengirim ulang undangan Peneliti untuk "${proj.title}". Setuju bergabung?`;

          await supabase.from('direct_messages').insert({
            sender_id: user.id,
            receiver_id: inv.user_id,
            body: dmBody
          });
        }

        showToast(`Undangan berhasil dikirim ulang ke ${pendingInvs.length} kandidat!`);
        btn.disabled = false;
        btn.textContent = '↻ Resend Invitation to Existing Person';
      });
    });

    container.querySelectorAll('[data-gov-proj]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.openProjectGovernance(btn.dataset.govProj, btn.dataset.govTitle);
      });
    });

    container.querySelectorAll('[data-revise-proj]').forEach(btn => {
      btn.addEventListener('click', () => {
        const proj = list.find(x => String(x.id) === String(btn.dataset.reviseProj));
        const targetType = proj?.entry_type === 'research' ? 'project' : (proj?.entry_type || 'project');
        activateSidebarTab('tab-my-commits');
        switchCommitType(targetType, 'update', btn.dataset.reviseProj);
      });
    });
  }

  function renderPubList(containerId, list, type, emptyMsg) {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!list.length) {
      container.innerHTML = `<p class="empty-note">${emptyMsg}</p>`;
      return;
    }
    container.innerHTML = list.map(pub => `
      <div class="list-item-card" style="flex-direction: column; align-items: stretch; gap: 8px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
          <div>
            <span class="badge-pill">${pub.category || type.toUpperCase()}</span>
            <h4 style="margin: 6px 0 2px; font-size: 1rem; color: #f8fafc;">${pub.title}</h4>
            <small>Author: ${pub.author_name || fullName} • ${new Date(pub.created_at).toLocaleDateString('id-ID')}</small>
          </div>
          <button type="button" class="save-row-btn" data-revise-pub="${pub.id}">Propose Update</button>
        </div>
        <p style="margin:0; font-size:0.85rem; color:#94a3b8;">${pub.summary || ''}</p>
      </div>
    `).join('');

    container.querySelectorAll('[data-revise-pub]').forEach(btn => {
      btn.addEventListener('click', () => {
        activateSidebarTab('tab-my-commits');
        switchCommitType(type, 'update', btn.dataset.revisePub);
      });
    });
  }

  function renderMyCommits(commits) {
    const container = document.getElementById('myCommitsHistoryList');
    const badge = document.getElementById('myCommitCountBadge');
    if (badge) badge.textContent = `${commits.length} COMMITS`;

    if (!commits.length) {
      container.innerHTML = '<p class="empty-note">You haven\'t submitted any commits yet.</p>';
      return;
    }

    container.innerHTML = commits.map(c => {
      const statusClass = c.status === 'approved'
        ? 'status-pill-approved'
        : c.status === 'rejected'
          ? 'status-pill-rejected'
          : 'status-pill-pending';

      return `
        <div class="list-item-card" style="flex-direction:column; align-items:stretch; gap:6px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong>[${(c.target_type || 'project').toUpperCase()} • ${(c.action_mode || 'update').toUpperCase()}] ${c.project_title}</strong>
            <span class="badge-pill ${statusClass}">${c.status.toUpperCase()}</span>
          </div>
          <small><strong>Reason:</strong> ${c.reason || c.commit_message} • ${new Date(c.created_at).toLocaleDateString('id-ID')}</small>
        </div>
      `;
    }).join('');
  }

  // === KELOLA & HAPUS KONTEN (KHUSUS ADMIN) ===
  function initAdminContentManager() {
    const manageSection = document.getElementById('adminManageContentSection');
    const categorySelect = document.getElementById('adminContentCategoryFilter');
    if (!manageSection || !categorySelect) return;

    manageSection.style.display = 'block';
    loadAdminContentList(categorySelect.value);

    categorySelect.addEventListener('change', () => {
      loadAdminContentList(categorySelect.value);
    });
  }

  async function loadAdminContentList(tableName) {
    const container = document.getElementById('adminContentListContainer');
    if (!container) return;

    container.innerHTML = `<p style="color: #94a3b8; font-size: 13px;">Memuat data ${tableName}...</p>`;

    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      container.innerHTML = `<p style="color: #f87171; font-size: 13px;">Gagal memuat data: ${error.message}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = `<p style="color: #94a3b8; font-size: 13px;">Belum ada item pada kategori ini.</p>`;
      return;
    }

    container.innerHTML = '';
    data.forEach((item) => {
      const itemTitle = item.title || item.name || 'Tanpa Judul';
      const itemMeta = item.division || item.category || (item.created_at ? new Date(item.created_at).toLocaleDateString('id-ID') : '');

      const row = document.createElement('div');
      row.style.cssText = 'display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 10px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255, 255, 255, 0.08);';

      row.innerHTML = `
        <div style="min-width: 0; flex: 1;">
          <div style="font-size: 14px; font-weight: 600; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${itemTitle}</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 2px;">${itemMeta}</div>
        </div>
        <button type="button" class="btn-delete-item" style="padding: 6px 12px; border-radius: 6px; border: 1px solid rgba(248, 113, 113, 0.4); background: rgba(239, 68, 68, 0.15); color: #fca5a5; font-size: 12px; font-weight: 600; cursor: pointer; flex-shrink: 0;">
          Hapus
        </button>
      `;

      const delBtn = row.querySelector('.btn-delete-item');
      delBtn.addEventListener('click', () => handleDeleteAdminItem(tableName, item, delBtn));

      container.appendChild(row);
    });
  }

  async function handleDeleteAdminItem(tableName, item, btnEl) {
    const itemTitle = item.title || item.name || 'item ini';
    const confirmed = window.confirm(`Yakin ingin menghapus permanen "${itemTitle}"?`);
    if (!confirmed) return;

    btnEl.disabled = true;
    btnEl.textContent = 'Menghapus...';

    const storagePaths = [];
    const extractStoragePath = (publicUrl) => {
      if (!publicUrl || typeof publicUrl !== 'string') return null;
      const marker = '/storage/v1/object/public/stoic-papers/';
      const idx = publicUrl.indexOf(marker);
      return idx !== -1 ? decodeURIComponent(publicUrl.slice(idx + marker.length)) : null;
    };

    ['pdf_url', 'file_url', 'doc_url', 'cover_url'].forEach((col) => {
      const p = extractStoragePath(item[col]);
      if (p) storagePaths.push(p);
    });

    if (Array.isArray(item.photo_urls)) {
      item.photo_urls.forEach((u) => {
        const p = extractStoragePath(u);
        if (p) storagePaths.push(p);
      });
    }

    if (storagePaths.length > 0) {
      await supabase.storage.from('stoic-papers').remove(storagePaths);
    }

    const { error } = await supabase
      .from(tableName)
      .delete()
      .eq('id', item.id);

    if (error) {
      showToast(`Gagal menghapus: ${error.message}`, true);
      btnEl.disabled = false;
      btnEl.textContent = 'Hapus';
      return;
    }

    showToast(`"${itemTitle}" berhasil dihapus.`);
    loadAdminContentList(tableName);
  }

  // =========================================================================
  // 6. SUBMIT FORM COMMIT & UPLOAD FILE (SMART DIFF ENGINE)
  // =========================================================================
  function computeDiffChanges(originalRecord, draftChanges) {
    if (!originalRecord) return draftChanges;
    const diff = {};
    for (const [key, newVal] of Object.entries(draftChanges)) {
      const oldVal = originalRecord[key] ?? '';
      const normNew = typeof newVal === 'number' ? newVal : String(newVal ?? '').trim();
      const normOld = typeof oldVal === 'number' ? oldVal : String(oldVal ?? '').trim();
      if (normNew !== normOld) {
        diff[key] = newVal;
      }
    }
    return diff;
  }

  document.getElementById('fullCommitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('submitCommitUploadBtn');
    const resetBtnState = () => {
      submitBtn.disabled = false;
      submitBtn.textContent = isAdmin ? 'Publish / Update Directly (Admin)' : 'Upload & Send Commit to Council';
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Validating & Uploading...';

    // === KHUSUS PROGRAM MASYARAKAT (ADMIN) ===
    if (currentCommitType === 'community') {
      const commTitle = document.getElementById('cCommTitle').value.trim();
      const commDocInput = document.getElementById('cCommDocFile');
      const docFile = commDocInput && commDocInput.files.length > 0 ? commDocInput.files[0] : null;
      const files = commPhotosInput ? Array.from(commPhotosInput.files).slice(0, 3) : [];

      if (!commTitle || !docFile || files.length === 0) {
        showToast('Judul program, file dokumen identitas, dan minimal 1 foto wajib diisi.', true);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publish Program Masyarakat';
        return;
      }

      const docPath = `community_programs/docs/${Date.now()}_${docFile.name.replace(/\s+/g, '_')}`;
      const { error: docUpErr } = await supabase.storage.from('stoic-papers').upload(docPath, docFile);
      if (docUpErr) {
        showToast(`Gagal upload dokumen: ${docUpErr.message}`, true);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publish Program Masyarakat';
        return;
      }
      const { data: docUrlData } = supabase.storage.from('stoic-papers').getPublicUrl(docPath);

      const uploadedUrls = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const path = `community_programs/${Date.now()}_${i + 1}_${file.name.replace(/\s+/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);
        if (upErr) {
          showToast(`Gagal upload foto: ${upErr.message}`, true);
          submitBtn.disabled = false;
          submitBtn.textContent = 'Publish Program Masyarakat';
          return;
        }
        const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
        uploadedUrls.push(uData.publicUrl);
      }

      const { error: commErr } = await supabase.from('community_programs').insert({
        title: commTitle,
        doc_url: docUrlData.publicUrl,
        photo_urls: uploadedUrls,
        created_by: user.id
      });

      submitBtn.disabled = false;
      submitBtn.textContent = 'Publish Program Masyarakat';

      if (commErr) {
        showToast(commErr.message, true);
      } else {
        e.target.reset();
        if (commPhotoNote) {
          commPhotoNote.textContent = 'Pilih 1 sampai 3 foto dokumentasi kegiatan.';
          commPhotoNote.style.color = '#94a3b8';
        }
        showToast('Program Masyarakat & dokumen berhasil dipublikasikan!');
      }
      return;
    }

    // === VALIDASI UMUM COMMIT ===
    const actionMode = actionModeSelect.value;
    const targetRecordId = actionMode === 'update' ? targetRecordSelect.value : null;
    const reason = document.getElementById('commitReason').value.trim();

    if (!reason) {
      showToast('Alasan pengajuan/perubahan (Reason) wajib diisi.', true);
      resetBtnState();
      return;
    }

    if (actionMode === 'update' && !targetRecordId) {
      showToast('Pilih item yang ingin di-update terlebih dahulu.', true);
      resetBtnState();
      return;
    }

    let itemTitle = '';
    let proposed_changes = {};

    // === 1. PROJECT COMMIT ===
    if (isTrackType(currentCommitType)) {
      const researchersVal = document.getElementById('cProjResearchers').value.trim();
      if (!researchersVal) {
        showToast('Pilih minimal satu peneliti dari daftar Connected People.', true);
        resetBtnState();
        return;
      }
      itemTitle = document.getElementById('cProjTitle').value.trim();
      if (!itemTitle) {
        showToast('Project Title wajib diisi.', true);
        resetBtnState();
        return;
      }

      const rawEstDate = document.getElementById('cProjEst').value;
      const formattedEst = rawEstDate
        ? new Date(rawEstDate + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
        : '';

      const rawBudgetNum = Number(document.getElementById('cProjFunding').value || 0);
      const formattedFunding = `$${rawBudgetNum.toLocaleString('en-US')} USD`;

      const baseText = document.getElementById('cProjBase').value.trim();
      const mapsUrl = (document.getElementById('cProjMapsUrl')?.value || '').trim();
      if (mapsUrl && !/^https:\/\/(www\.)?(google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(mapsUrl)) {
        showToast('URL Maps harus berupa tautan Google Maps yang valid.', true);
        resetBtnState();
        return;
      }
      const combinedBase = mapsUrl ? `${baseText} (${mapsUrl})` : baseText;
      const candidateLeaderId = document.getElementById('cProjCandidateLeader')?.value || user.id;
      const candidateProf = allProfilesCache.find(p => p.id === candidateLeaderId);
      const otherCandidates = selectedCandidateResearchers.filter(r => r.id !== user.id);

      const draftProject = {
        title: itemTitle,
        entry_type: currentCommitType,
        tag: (document.getElementById('cProjTag').value.trim() || currentCommitType).toUpperCase(),
        status: document.getElementById('cProjStatus').value,
        researchers: fullName,
        candidate_researchers: selectedCandidateResearchers.map(r => ({ id: r.id, full_name: r.full_name })),
        readme_summary: document.getElementById('cProjReadme').value.trim(),
        est_completion: formattedEst,
        funding_need: formattedFunding,
        base_location: combinedBase,
        affiliations: document.getElementById('cProjAffiliations').value.trim(),
        progress: parseInt(cProjProgress.value, 10),
        candidate_leader_id: candidateLeaderId,
        candidate_leader_name: candidateProf?.full_name || fullName,
        participants: otherCandidates.map(r => ({ id: r.id, full_name: r.full_name }))
      };

      const originalProj = actionMode === 'update'
        ? allProjects.find(p => String(p.id) === String(targetRecordId))
        : null;

      proposed_changes = computeDiffChanges(originalProj, draftProject);

      // Cek upload file baru (selalu dihitung sebagai perubahan nyata)
      const readmeFileInput = document.getElementById('cProjReadmeFile');
      if (readmeFileInput && readmeFileInput.files.length > 0) {
        const file = readmeFileInput.files[0];
        const path = `projects/readme_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);
        if (upErr) {
          showToast(`Gagal upload README.md: ${upErr.message}`, true);
          resetBtnState();
          return;
        }
        const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
        proposed_changes.readme_url = uData.publicUrl;
      }

      const budgetFileInput = document.getElementById('cProjBudgetFile');
      if (budgetFileInput && budgetFileInput.files.length > 0) {
        const file = budgetFileInput.files[0];
        const path = `projects/budget_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);
        if (upErr) {
          showToast(`Gagal upload Anggaran PDF: ${upErr.message}`, true);
          resetBtnState();
          return;
        }
        const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
        proposed_changes.budget_url = uData.publicUrl;
      }

    // === 2. RESEARCH PAPER COMMIT ===
    } else if (currentCommitType === 'paper') {
      itemTitle = document.getElementById('cPubTitle').value.trim();
      if (!itemTitle) {
        showToast('Judul Research Paper wajib diisi.', true);
        resetBtnState();
        return;
      }

      const draftPaper = {
        title: itemTitle,
        category: 'Research Paper',
        author_name: document.getElementById('cPubAuthor').value.trim() || fullName,
        summary: document.getElementById('cPubSummary').value.trim()
      };

      const originalPaper = actionMode === 'update'
        ? allPublications.find(p => String(p.id) === String(targetRecordId))
        : null;

      proposed_changes = computeDiffChanges(originalPaper, draftPaper);

      const paperInput = document.getElementById('cPaperPdfFile');
      if (paperInput && paperInput.files.length > 0) {
        const file = paperInput.files[0];
        const path = `papers/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);
        if (upErr) {
          showToast(`Gagal upload PDF Paper: ${upErr.message}`, true);
          resetBtnState();
          return;
        }
        const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
        proposed_changes.file_url = uData.publicUrl;
      }

    // === 3. ARTICLE / BRIEF COMMIT ===
    } else {
      itemTitle = document.getElementById('cPubTitle').value.trim();
      if (!itemTitle) {
        showToast('Judul Artikel wajib diisi.', true);
        resetBtnState();
        return;
      }

      const draftArticle = {
        title: itemTitle,
        category: document.getElementById('cPubCategory').value,
        author_name: document.getElementById('cPubAuthor').value.trim() || fullName,
        summary: document.getElementById('cPubSummary').value.trim()
      };

      const originalArticle = actionMode === 'update'
        ? allPublications.find(p => String(p.id) === String(targetRecordId))
        : null;

      proposed_changes = computeDiffChanges(originalArticle, draftArticle);

      const jsonInput = document.getElementById('cArticleJsonFile');
      let parsedArticleJson = null;
      let jsonFileUrl = null;

      if (jsonInput && jsonInput.files.length > 0) {
        const file = jsonInput.files[0];
        try {
          const rawText = await file.text();
          parsedArticleJson = JSON.parse(rawText);
          if (!parsedArticleJson.sections || !Array.isArray(parsedArticleJson.sections)) {
            throw new Error('Struktur JSON harus memiliki array "sections".');
          }
        } catch (parseErr) {
          showToast(`Format JSON tidak valid: ${parseErr.message}`, true);
          resetBtnState();
          return;
        }

        const path = `articles/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);
        if (!upErr) {
          const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
          jsonFileUrl = uData.publicUrl;
        }
      } else {
        const builtObj = buildArticleJsonObject();
        const hasRealContent = builtObj.sections.some(
          s => (s.paragraphs && s.paragraphs.length > 0) || s.quote || (s.bullets && s.bullets.length > 0)
        );

        if (actionMode === 'new' && !hasRealContent) {
          showToast('Tulis minimal satu paragraf di Visual JSON Builder atau upload file .json.', true);
          resetBtnState();
          return;
        }

        if (hasRealContent) {
          parsedArticleJson = builtObj;
          const jsonBlob = new Blob([JSON.stringify(parsedArticleJson, null, 2)], { type: 'application/json' });
          const path = `articles/${Date.now()}_${itemTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
          const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, jsonBlob);
          if (!upErr) {
            const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
            jsonFileUrl = uData.publicUrl;
          }
        }
      }

      if (parsedArticleJson) proposed_changes.article_json = parsedArticleJson;
      if (jsonFileUrl) proposed_changes.file_url = jsonFileUrl;
    }

    // === GUARD ANTI-COMMIT KOSONG ===
    if (Object.keys(proposed_changes).length === 0) {
      showToast('Commit tidak bisa dikirim karena belum ada data atau file yang diubah dari versi sebelumnya.', true);
      resetBtnState();
      return;
    }

    // === EKSEKUSI SIMPAN KE ANTREAN REVIEW ADMIN PANEL ===
    const candidateLeaderId = document.getElementById('cProjCandidateLeader')?.value || user.id;
    const candidateProf = allProfilesCache.find(p => p.id === candidateLeaderId);
    const leaderDisplayName = candidateProf?.full_name || fullName;
    const isSelfLeader = candidateLeaderId === user.id;
    const otherMembers = selectedCandidateResearchers.filter(r => r.id && r.id !== user.id && r.id !== candidateLeaderId);
    const needsApproval = !isSelfLeader || otherMembers.length > 0;

    const initialCommitStatus = (isTrackType(currentCommitType) && actionMode === 'new' && needsApproval)
      ? 'inprocess'
      : 'pending';

    const { data: insertedCommit, error } = await supabase
      .from('project_commits')
      .insert({
        project_id: isTrackType(currentCommitType) ? targetRecordId : null,
        target_type: currentCommitType,
        action_mode: actionMode,
        target_record_id: targetRecordId,
        project_title: itemTitle,
        submitted_by: user.email,
        commit_message: reason,
        reason,
        proposed_changes,
        status: initialCommitStatus
      })
      .select()
      .single();

    resetBtnState();

    if (error) {
      showToast('Gagal menyimpan commit: ' + error.message, true);
      return;
    }

    // Kirim Automatic DM langsung saat pengajuan baru (tanpa redirect ke forum)
    if (isTrackType(currentCommitType) && actionMode === 'new') {
      const typeLabel = currentCommitType === 'contingent' ? 'Contingent' : currentCommitType === 'program' ? 'Program' : 'Project';

      const { data: createdProj } = await supabase
        .from('projects')
        .insert({
          title: itemTitle,
          entry_type: currentCommitType,
          tag: proposed_changes.tag || currentCommitType.toUpperCase(),
          status: needsApproval ? 'In Queue' : 'Pending Council',
          approval_stage: needsApproval ? 'inprocess' : 'discussed',
          progress: proposed_changes.progress ?? 0,
          creator_id: user.id,
          leader_id: isSelfLeader ? user.id : null,
          leader_name: isSelfLeader ? fullName : `Calon: ${leaderDisplayName}`,
          candidate_leader_id: candidateLeaderId,
          candidate_leader_name: leaderDisplayName,
          researchers: proposed_changes.researchers || fullName,
          readme_summary: proposed_changes.readme_summary || '',
          est_completion: proposed_changes.est_completion || '',
          funding_need: proposed_changes.funding_need || '$0 USD',
          base_location: proposed_changes.base_location || '',
          affiliations: proposed_changes.affiliations || ''
        })
        .select()
        .single();

      if (createdProj) {
        await supabase.from('project_commits').update({
          project_id: createdProj.id,
          status: needsApproval ? 'inprocess' : 'discussed'
        }).eq('id', insertedCommit.id);

        await supabase.from('project_members').upsert({
          project_id: createdProj.id,
          user_id: user.id,
          member_role: isSelfLeader ? 'leader' : 'member'
        }, { onConflict: 'project_id,user_id' });

        // 1. Auto-DM ke Calon Ketua (jika bukan diri sendiri)
        if (!isSelfLeader) {
          const { data: leaderInv } = await supabase.from('project_invitations').insert({
            project_id: createdProj.id,
            user_id: candidateLeaderId,
            invited_by: user.id,
            direction: 'invite',
            proposed_role: 'leader',
            message: `Pencalonan Ketua untuk ${typeLabel}: ${itemTitle}`,
            status: 'pending'
          }).select().single();

          if (leaderInv) {
            await supabase.from('direct_messages').insert({
              sender_id: user.id,
              receiver_id: candidateLeaderId,
              body: `[GOV_LEADER_NOM|PROJ:${createdProj.id}|INV:${leaderInv.id}|TYPE:${typeLabel}|TITLE:${itemTitle}|FROM:${fullName}]\n${fullName} mencalonkan Anda sebagai Ketua untuk ${typeLabel} "${itemTitle}". Apakah Anda menyetujui pencalonan ini?`
            });
          }
        }

        // 2. Auto-DM ke Semua Calon Peneliti
        for (const member of otherMembers) {
          const { data: memInv } = await supabase.from('project_invitations').insert({
            project_id: createdProj.id,
            user_id: member.id,
            invited_by: user.id,
            direction: 'invite',
            proposed_role: 'member',
            message: `Undangan Peneliti untuk ${typeLabel}: ${itemTitle}`,
            status: 'pending'
          }).select().single();

          if (memInv) {
            await supabase.from('direct_messages').insert({
              sender_id: user.id,
              receiver_id: member.id,
              body: `[GOV_MEMBER_INVITE|PROJ:${createdProj.id}|INV:${memInv.id}|TYPE:${typeLabel}|TITLE:${itemTitle}|LEADER:${leaderDisplayName}]\n${fullName} mengajak Anda menjadi Peneliti di ${typeLabel} "${itemTitle}" dengan calon ketua ${leaderDisplayName}. Apakah Anda setuju bergabung?`
            });
          }
        }
      }
    }

    const changedCount = Object.keys(proposed_changes).length;
    e.target.reset();
    cProjProgressVal.textContent = '50%';
    showToast(`Inisiatif masuk antrean (${changedCount} perubahan) & Automatic DM terkirim!`);
    loadMemberWorkspace();
  });

  await loadMemberWorkspace();

  // =========================================================================
  // 7. ID CARD STUDIO, STOIC BADGES & LINKEDIN-STYLE CONTRIBUTIONS CV
  // =========================================================================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const BANNER_PRESETS = {
    obsidian: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    nebula: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #0f172a 100%)',
    emerald: 'linear-gradient(135deg, #064e3b 0%, #065f46 55%, #090d16 100%)',
    crimson: 'linear-gradient(135deg, #450a0a 0%, #7f1d1d 55%, #090d16 100%)',
    aurum: 'linear-gradient(135deg, #451a03 0%, #78350f 55%, #0f172a 100%)'
  };

  let activeBannerBgKey = 'obsidian';
  let activeBannerUrl = '';
  let clearBannerRequested = false;
  let selectedBadgeIds = [];
  let userContributions = [];
  let draftContribSkills = [];

  async function countPdfPages(file) {
    const buffer = await file.arrayBuffer();
    const text = new TextDecoder('latin1').decode(buffer);
    const matches = text.match(/\/Type\s*\/Page[^s]/g);
    return matches ? matches.length : 1;
  }

  function getCatalogBadges(prof) {
    const pts = Number(prof?.merit_points || 0);
    const projCount = Number(document.getElementById('statMyProjects')?.textContent || 0);
    const paperCount = Number(document.getElementById('statMyPapers')?.textContent || 0);
    const articleCount = Number(document.getElementById('statMyArticles')?.textContent || 0);
    const role = (prof?.classification || 'member').toLowerCase();

    return [
      { id: 'verified_member', badgeCode: 'BDG-01', label: 'Verified Investigator', unlocked: true, desc: 'Akun peneliti terverifikasi' },
      { id: 'active_researcher', badgeCode: 'BDG-02', label: 'Active Researcher', unlocked: projCount >= 1, desc: 'Terlibat minimal 1 proyek' },
      { id: 'published_scholar', badgeCode: 'BDG-03', label: 'Published Scholar', unlocked: paperCount >= 1, desc: 'Menerbitkan minimal 1 paper' },
      { id: 'editorial_voice', badgeCode: 'BDG-04', label: 'Editorial Contributor', unlocked: articleCount >= 1, desc: 'Menulis minimal 1 artikel' },
      { id: 'merit_500', badgeCode: 'BDG-05', label: '500+ Merit Honor', unlocked: pts >= 500, desc: 'Mencapai 500 Merit Points' },
      { id: 'council_mentor', badgeCode: 'BDG-06', label: 'Mentor / Council', unlocked: ['teacher', 'administrator', 'council'].includes(role), desc: 'Khusus Mentor / Council' }
    ];
  }

  function renderStudioBadgeSelector(prof) {
    const container = document.getElementById('studioBadgeSelectorList');
    if (!container) return;
    const catalog = getCatalogBadges(prof);

    container.innerHTML = catalog.map(b => {
      const checked = selectedBadgeIds.includes(b.id);
      return `
        <label class="badge-select-item ${b.unlocked ? '' : 'is-locked'}">
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="checkbox" value="${b.id}" ${checked ? 'checked' : ''} ${b.unlocked ? '' : 'disabled'}>
            <span style="font-family:monospace; font-size:10px; color:#93c5fd; border:1px solid rgba(147,197,253,0.35); padding:1px 5px; border-radius:4px;">${b.badgeCode}</span>
            <strong>${b.label}</strong>
          </div>
          <small style="color:#94a3b8; font-size:11px;">${b.unlocked ? b.desc : '🔒 ' + b.desc}</small>
        </label>
      `;
    }).join('');

    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        const checkedBoxes = Array.from(container.querySelectorAll('input[type="checkbox"]:checked'));
        if (checkedBoxes.length > 4) {
          cb.checked = false;
          showToast('Maksimal 4 STOIC Badge yang dapat dipajang di ID Card.', true);
          return;
        }
        selectedBadgeIds = checkedBoxes.map(x => x.value);
        updateIdCardPreview(prof);
      });
    });
  }

  function renderDraftContribSkills() {
    const box = document.getElementById('contribSelectedSkillsChips');
    if (!box) return;
    box.innerHTML = draftContribSkills.map((sk, idx) => `
      <span class="skill-chip-pill">${escapeHtml(sk)} <button type="button" data-rm-sk="${idx}">✕</button></span>
    `).join('');

    box.querySelectorAll('button[data-rm-sk]').forEach(btn => {
      btn.addEventListener('click', () => {
        draftContribSkills.splice(Number(btn.dataset.rmSk), 1);
        renderDraftContribSkills();
      });
    });
  }

  function renderContributionsLists() {
    const formList = document.getElementById('studioContributionsList');
    const prevList = document.getElementById('previewContributionsList');
    const prevCount = document.getElementById('previewContribCount');
    if (prevCount) prevCount.textContent = userContributions.length;

    if (formList) {
      if (userContributions.length === 0) {
        formList.innerHTML = `<p class="empty-note" style="font-size:12px;">Belum ada kontribusi tercatat. Klik "+ Add Contribution" untuk menambah riwayat CV.</p>`;
      } else {
        formList.innerHTML = userContributions.map((item, idx) => `
          <div class="contrib-cv-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div>
                <span class="contrib-type-tag">${escapeHtml(item.type)}</span>
                <div style="font-size:13.5px; font-weight:600; color:#fff; margin-top:5px;">${escapeHtml(item.eventName)}</div>
                <div style="font-size:12px; color:#cbd5e1;">Organizer: ${escapeHtml(item.organizer)}</div>
              </div>
              <button type="button" class="gov-btn-sm is-danger" data-del-contrib="${idx}">Hapus</button>
            </div>
            ${item.description ? `<p style="font-size:12px; color:#94a3b8; line-height:1.45;">${escapeHtml(item.description)}</p>` : ''}
            ${item.skills?.length ? `<div style="display:flex; flex-wrap:wrap; gap:5px;">${item.skills.map(s => `<span class="skill-chip-pill">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
            ${item.attachmentUrl ? `<a href="${item.attachmentUrl}" target="_blank" rel="noopener" style="font-size:11.5px; color:#93c5fd; text-decoration:underline;">Lihat Lampiran Bukti (${escapeHtml(item.attachmentName || 'File')}) ↗</a>` : ''}
          </div>
        `).join('');

        formList.querySelectorAll('button[data-del-contrib]').forEach(btn => {
          btn.addEventListener('click', () => {
            userContributions.splice(Number(btn.dataset.delContrib), 1);
            renderContributionsLists();
          });
        });
      }
    }

    if (prevList) {
      if (userContributions.length === 0) {
        prevList.innerHTML = `<span style="font-size:11.5px; color:#64748b;">Belum ada kontribusi yang ditambahkan.</span>`;
      } else {
        prevList.innerHTML = userContributions.slice(0, 3).map(item => `
          <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px 10px;">
            <div style="font-size:10px; color:#93c5fd; text-transform:uppercase; font-family:monospace;">${escapeHtml(item.type)}</div>
            <div style="font-size:12.5px; font-weight:600; color:#f8fafc;">${escapeHtml(item.eventName)}</div>
            <div style="font-size:11px; color:#94a3b8;">${escapeHtml(item.organizer)}</div>
          </div>
        `).join('');
      }
    }
  }

  function formatBirthdayDDMM(rawVal) {
    const val = String(rawVal || '').trim();
    if (!val) return '-';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [, mm, dd] = val.split('-');
      return `${dd}/${mm}`;
    }
    return val;
  }

  let registeredCompanyNames = [];
  async function loadRegisteredCompaniesForStudio() {
    const { data } = await supabase
      .from('affiliated_companies')
      .select('company_name, relation_category')
      .order('company_name', { ascending: true });
    registeredCompanyNames = (data || []).map(c => c.company_name.trim()).filter(Boolean);
    return data || [];
  }

  async function syncIdCardStudio(prof) {
    if (!prof) return;
    const role = (prof.classification || 'member').toLowerCase();
    const companiesData = await loadRegisteredCompaniesForStudio();

    const pubLink = document.getElementById('openPublicProfileBtn');
    if (pubLink) {
      pubLink.href = prof.stoic_id ? `profile.html?id=${encodeURIComponent(prof.stoic_id)}` : `profile.html?uid=${user.id}`;
    }

    activeBannerBgKey = prof.banner_bg && BANNER_PRESETS[prof.banner_bg] ? prof.banner_bg : 'obsidian';
    activeBannerUrl = prof.banner_url || '';
    clearBannerRequested = false;
    selectedBadgeIds = Array.isArray(prof.featured_badges) ? [...prof.featured_badges] : ['verified_member'];
    userContributions = Array.isArray(prof.contributions) ? [...prof.contributions] : [];

    document.querySelectorAll('#bannerBgSwatchList .bg-swatch-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.bgKey === activeBannerBgKey);
    });

    const borderSel = document.getElementById('studioAvatarBorder');
    if (borderSel) borderSel.value = prof.avatar_border || 'default';

    const instInput = document.getElementById('studioInstitution');
    const affCompSelect = document.getElementById('studioAffiliationCompanySelect');
    const verifyNote = document.getElementById('studioOrgVerifyNote');

    document.getElementById('studioFullName').value = prof.full_name || '';
    const bdayInput = document.getElementById('studioBirthday');
    if (bdayInput) {
      bdayInput.value = /^\d{4}-\d{2}-\d{2}$/.test(prof.birthday_ddmm || '') ? prof.birthday_ddmm : '';
    }
    document.getElementById('studioRegion').value = prof.pic_region || prof.region || '';
    if (document.getElementById('studioExpertise')) document.getElementById('studioExpertise').value = prof.expertise_field || '';
    if (document.getElementById('studioHobby')) document.getElementById('studioHobby').value = prof.hobby || '';
    if (document.getElementById('studioDream')) document.getElementById('studioDream').value = prof.dream || '';
    const bioEl = document.getElementById('inputCardBio');
    const bioCnt = document.getElementById('bioCharCounter');
    if (bioEl) {
      bioEl.value = prof.bio || '';
      if (bioCnt) bioCnt.textContent = `${bioEl.value.length} / 100`;
    }

    const platSel = document.getElementById('selectSocialPlatform');
    const urlInp = document.getElementById('inputSocialUrl');
    if (platSel && urlInp) {
      platSel.value = prof.social_platform || '';
      platSel.dispatchEvent(new Event('change'));
      urlInp.value = prof.social_url || '';
    }

    const currentOrgName = (prof.company_name || prof.institution || '').trim();
    instInput.value = currentOrgName;
    document.getElementById('studioPortfolio').value = prof.company_portfolio || '';
    document.getElementById('studioEducation').value = prof.education_history || '';

    const orgGroup = document.getElementById('studioOrgGroup');
    const orgLabel = document.getElementById('studioOrgLabel');
    const portGroup = document.getElementById('studioPortfolioGroup');
    const eduGroup = document.getElementById('studioEducationGroup');

    orgGroup.style.display = 'block';
    portGroup.style.display = 'none';
    eduGroup.style.display = 'none';
    instInput.style.display = 'block';
    instInput.readOnly = false;
    instInput.style.opacity = '1';
    if (affCompSelect) affCompSelect.style.display = 'none';
    if (verifyNote) verifyNote.style.display = 'none';

    if (role === 'affiliation') {
      orgLabel.textContent = 'Nama Perusahaan (Wajib Terdaftar di STOIC)';
      portGroup.style.display = 'block';

      const isRegistered = registeredCompanyNames.some(
        c => c.toLowerCase() === currentOrgName.toLowerCase()
      );

      if (isRegistered) {
        instInput.readOnly = true;
        instInput.style.opacity = '0.8';
        if (verifyNote) {
          verifyNote.style.display = 'block';
          verifyNote.style.color = '#86efac';
          verifyNote.textContent = '✓ Perusahaan terverifikasi & terdaftar resmi di STOIC.';
        }
      } else {
        instInput.style.display = 'none';
        if (affCompSelect) {
          affCompSelect.style.display = 'block';
          affCompSelect.innerHTML = companiesData.length
            ? '<option value="">-- Pilih Perusahaan Terdaftar --</option>' +
              companiesData.map(c => `<option value="${escapeHtml(c.company_name)}">${escapeHtml(c.company_name)} [${(c.relation_category || 'PARTNER').toUpperCase()}]</option>`).join('')
            : '<option value="">Belum ada perusahaan terdaftar di sistem</option>';
          affCompSelect.onchange = () => {
            instInput.value = affCompSelect.value;
            updateIdCardPreview(prof);
          };
        }
        if (verifyNote) {
          verifyNote.style.display = 'block';
          verifyNote.style.color = '#fde047';
          verifyNote.textContent = '⚠ Pilih nama perusahaan yang sudah terdaftar resmi oleh Council.';
        }
      }
    } else if (role === 'teacher') {
      orgGroup.style.display = 'none';
      eduGroup.style.display = 'block';
    } else if (role === 'administrator' || role === 'council') {
      orgLabel.textContent = 'Institusi';
    } else {
      orgLabel.textContent = 'Sekolah Asal';
    }

    renderStudioBadgeSelector(prof);
    renderContributionsLists();
    updateIdCardPreview(prof);
  }

  function updateIdCardPreview(prof) {
    if (!prof) return;
    const role = (prof.classification || 'member').toLowerCase();
    const nameVal = document.getElementById('studioFullName').value.trim() || prof.full_name || 'Member';
    const bdayVal = formatBirthdayDDMM(document.getElementById('studioBirthday')?.value);
    const affSelVal = document.getElementById('studioAffiliationCompanySelect')?.value?.trim();
    const regionVal = document.getElementById('studioRegion').value.trim() || prof.pic_region || 'National';
    const expVal = document.getElementById('studioExpertise')?.value.trim() || 'General Inquiry';
    const hobbyVal = document.getElementById('studioHobby')?.value.trim() || '-';
    const dreamVal = document.getElementById('studioDream')?.value.trim() || '-';
    const instVal = (role === 'affiliation' ? (affSelVal || document.getElementById('studioInstitution').value.trim()) : document.getElementById('studioInstitution').value.trim()) || '-';
    const portfolioVal = document.getElementById('studioPortfolio').value.trim() || 'Belum tercatat';
    const eduVal = document.getElementById('studioEducation').value.trim() || '-';
    const borderKey = document.getElementById('studioAvatarBorder')?.value || 'default';

    const bannerBox = document.getElementById('previewBannerBox');
    if (bannerBox) {
      bannerBox.style.backgroundImage = (activeBannerUrl && !clearBannerRequested)
        ? `url('${activeBannerUrl}')`
        : (BANNER_PRESETS[activeBannerBgKey] || BANNER_PRESETS.obsidian);
    }

    const avatarFrame = document.getElementById('previewAvatarFrame');
    if (avatarFrame) avatarFrame.className = `avatar-frame-wrap border-${borderKey}`;

    const badgesRow = document.getElementById('previewBadgesRow');
    if (badgesRow) {
      const catalog = getCatalogBadges(prof);
      const activeBadges = catalog.filter(b => selectedBadgeIds.includes(b.id));
      badgesRow.innerHTML = activeBadges.map(b => `<span class="achievement-pill" data-badge-id="${b.id}">[${b.badgeCode}] ${b.label}</span>`).join('');
    }

    document.getElementById('previewAvatarImg').src = prof.avatar_url || 'assets/media/stoic_main_logo.png';
    document.getElementById('previewStoicId').textContent = prof.stoic_id || 'STOIC-ID';
    document.getElementById('previewFullName').textContent = nameVal;
    if (document.getElementById('previewExpertise')) document.getElementById('previewExpertise').textContent = expVal;
    document.getElementById('previewRegion').textContent = `Region: ${regionVal}`;
    const prevBio = document.getElementById('previewBio');
    const curBio = (document.getElementById('inputCardBio')?.value || '').trim();
    if (prevBio) {
      prevBio.textContent = curBio;
      prevBio.style.display = curBio ? 'block' : 'none';
    }

    const prevSocial = document.getElementById('previewSocialWrap');
    const curPlat = document.getElementById('selectSocialPlatform')?.value || '';
    const curUrl = (document.getElementById('inputSocialUrl')?.value || '').trim();
    if (prevSocial) {
      if (curPlat && SOCIAL_RULES[curPlat]) {
        const safeHref = /^https?:\/\//i.test(curUrl) ? escapeHtml(curUrl) : '#';
        prevSocial.innerHTML = `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; justify-content:flex-start; gap:7px; width:100%; text-align:left; padding:8px 12px; border-radius:8px; font-size:11.5px; font-weight:600; text-decoration:none; color:#93c5fd; background:rgba(147,197,253,0.1); border:1px solid rgba(147,197,253,0.3);">🔗 ${SOCIAL_RULES[curPlat].label} Profile ↗</a>`;
        prevSocial.style.display = 'block';
      } else {
        prevSocial.style.display = 'none';
      }
    }
    if (document.getElementById('previewBirthdayValue')) document.getElementById('previewBirthdayValue').textContent = bdayVal;
    if (document.getElementById('previewHobbyValue')) document.getElementById('previewHobbyValue').textContent = hobbyVal;
    if (document.getElementById('previewDreamValue')) document.getElementById('previewDreamValue').textContent = dreamVal;
    document.getElementById('previewMeritValue').textContent = `${prof.merit_points || 0} PTS`;

    const box = document.getElementById('previewStatusBox');
    const rTitle = document.getElementById('previewRoleTitle');
    const rSub = document.getElementById('previewRoleSub');
    const pOrgLabel = document.getElementById('previewOrgLabel');
    const pOrgVal = document.getElementById('previewOrgValue');
    const pPortRow = document.getElementById('previewPortfolioRow');
    const pPortVal = document.getElementById('previewPortfolioValue');

    pPortRow.style.display = 'none';

    if (role === 'affiliation') {
      box.style.cssText = 'padding:10px 14px;border-radius:10px;font-size:12px;background:rgba(203,213,225,0.18);border:1px solid #cbd5e1;color:#f1f5f9;';
      rTitle.textContent = 'AFFILIATION PARTNER';
      rSub.textContent = 'Corporate & Institutional Sponsor';
      pOrgLabel.textContent = 'Nama Perusahaan';
      pOrgVal.textContent = instVal;
      pPortRow.style.display = 'flex';
      pPortVal.textContent = portfolioVal;
    } else if (role === 'teacher') {
      box.style.cssText = 'padding:10px 14px;border-radius:10px;font-size:12px;background:rgba(16,185,129,0.18);border:1px solid #10b981;color:#a7f3d0;';
      rTitle.textContent = 'TEACHER / MENTOR';
      rSub.textContent = 'Academic & Research Supervisor';
      pOrgLabel.textContent = 'Riwayat Pendidikan';
      pOrgVal.textContent = eduVal;
    } else if (role === 'administrator') {
      box.style.cssText = 'padding:10px 14px;border-radius:10px;font-size:12px;background:rgba(59,130,246,0.2);border:1px solid #3b82f6;color:#bfdbfe;';
      rTitle.textContent = 'ADMINISTRATOR';
      rSub.textContent = `Regional PIC (${regionVal})`;
      pOrgLabel.textContent = 'Institusi';
      pOrgVal.textContent = instVal;
    } else if (role === 'council') {
      box.style.cssText = 'padding:10px 14px;border-radius:10px;font-size:12px;background:rgba(239,68,68,0.2);border:1px solid #ef4444;color:#fecaca;';
      rTitle.textContent = 'CONSORTIUM COUNCIL';
      rSub.textContent = 'Executive Governance Board';
      pOrgLabel.textContent = 'Institusi';
      pOrgVal.textContent = instVal;
    } else {
      box.style.cssText = 'padding:10px 14px;border-radius:10px;font-size:12px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);color:#f8fafc;';
      rTitle.textContent = role.toUpperCase();
      rSub.textContent = 'Verified Student Investigator';
      pOrgLabel.textContent = 'Sekolah Asal';
      pOrgVal.textContent = instVal;
    }
  }

  document.getElementById('studioBirthday')?.addEventListener('change', () => updateIdCardPreview(profile));

  document.querySelectorAll('.ach-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ach-subtab-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      const target = btn.dataset.achTab;
      document.getElementById('achPanelStoicBadges').style.display = target === 'stoic-badges' ? 'block' : 'none';
      document.getElementById('achPanelContributions').style.display = target === 'contributions' ? 'flex' : 'none';
    });
  });

  document.getElementById('toggleContribFormBtn')?.addEventListener('click', () => {
    const box = document.getElementById('contribBuilderBox');
    box.style.display = box.style.display === 'none' ? 'flex' : 'none';
  });

  document.getElementById('cancelContribBtn')?.addEventListener('click', () => {
    document.getElementById('contribBuilderBox').style.display = 'none';
  });

  document.getElementById('addContribSkillBtn')?.addEventListener('click', () => {
    const sel = document.getElementById('contribSkillSelect');
    const val = sel?.value;
    if (!val) return;
    if (!draftContribSkills.includes(val)) {
      draftContribSkills.push(val);
      renderDraftContribSkills();
    }
    sel.value = '';
  });

  document.getElementById('saveContribItemBtn')?.addEventListener('click', async () => {
    const typeVal = document.getElementById('contribType').value;
    const eventVal = document.getElementById('contribEventName').value.trim();
    const orgVal = document.getElementById('contribOrganizer').value.trim();
    const descVal = document.getElementById('contribDescription').value.trim();
    const fileInput = document.getElementById('contribAttachmentFile');
    const file = fileInput?.files[0];

    if (!eventVal || !orgVal) {
      showToast('Name of Event dan Organizer wajib diisi.', true);
      return;
    }

    const saveBtn = document.getElementById('saveContribItemBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Memproses...';

    try {
      let attachmentUrl = '';
      let attachmentName = '';

      if (file) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pages = await countPdfPages(file);
          if (pages > 3) {
            throw new Error(`Lampiran PDF memiliki ${pages} halaman. Maksimal hanya 3 halaman.`);
          }
        }
        const cleanName = file.name.replace(/\s+/g, '_');
        const path = `contributions/${user.id}/${Date.now()}_${cleanName}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file, { upsert: true });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from('stoic-papers').getPublicUrl(path);
        attachmentUrl = pub.publicUrl;
        attachmentName = file.name;
      }

      userContributions.unshift({
        id: 'cnt_' + Date.now(),
        type: typeVal,
        eventName: eventVal,
        organizer: orgVal,
        description: descVal,
        skills: [...draftContribSkills],
        attachmentUrl,
        attachmentName
      });

      document.getElementById('contribEventName').value = '';
      document.getElementById('contribOrganizer').value = '';
      document.getElementById('contribDescription').value = '';
      if (fileInput) fileInput.value = '';
      draftContribSkills = [];
      renderDraftContribSkills();
      renderContributionsLists();
      document.getElementById('contribBuilderBox').style.display = 'none';
      showToast('Contribution ditambahkan ke daftar! Jangan lupa klik "Simpan Semua Perubahan".');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Tambahkan ke Daftar CV';
    }
  });

  document.querySelectorAll('#bannerBgSwatchList .bg-swatch-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeBannerBgKey = btn.dataset.bgKey;
      clearBannerRequested = true;
      document.getElementById('studioBannerFile').value = '';
      document.querySelectorAll('#bannerBgSwatchList .bg-swatch-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      updateIdCardPreview(profile);
    });
  });

  document.getElementById('studioBannerFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      clearBannerRequested = false;
      activeBannerUrl = URL.createObjectURL(file);
      updateIdCardPreview(profile);
    }
  });

  document.getElementById('clearBannerImgBtn')?.addEventListener('click', () => {
    clearBannerRequested = true;
    activeBannerUrl = '';
    document.getElementById('studioBannerFile').value = '';
    updateIdCardPreview(profile);
  });

  ['studioFullName', 'studioRegion', 'studioExpertise', 'studioHobby', 'studioDream', 'studioInstitution', 'studioPortfolio', 'studioEducation', 'studioAvatarBorder', 'inputCardBio', 'selectSocialPlatform', 'inputSocialUrl'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => updateIdCardPreview(profile));
    document.getElementById(id)?.addEventListener('change', () => updateIdCardPreview(profile));
  });

  document.getElementById('studioAvatarFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) document.getElementById('previewAvatarImg').src = URL.createObjectURL(file);
  });

  document.getElementById('idCardStudioForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!user || !profile) return;

    const btn = document.getElementById('saveIdCardStudioBtn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const role = (profile.classification || 'member').toLowerCase();
      const affSelVal = document.getElementById('studioAffiliationCompanySelect')?.value?.trim();
      const resolvedOrg = role === 'affiliation'
        ? (affSelVal || document.getElementById('studioInstitution').value.trim())
        : document.getElementById('studioInstitution').value.trim();

      if (role === 'affiliation') {
        const validCompany = registeredCompanyNames.some(
          c => c.toLowerCase() === resolvedOrg.toLowerCase()
        );
        if (!resolvedOrg || !validCompany) {
          throw new Error('Perusahaan wajib dipilih dari daftar perusahaan yang sudah terdaftar resmi di STOIC.');
        }
      }

      const socialCheck = validateSocialAccount();
      if (!socialCheck.ok) {
        throw new Error(socialCheck.message);
      }
      const bioValue = (document.getElementById('inputCardBio')?.value || '').trim().slice(0, 100);

      const updates = {
        full_name: document.getElementById('studioFullName').value.trim(),
        birthday_ddmm: document.getElementById('studioBirthday')?.value || null,
        pic_region: document.getElementById('studioRegion').value.trim(),
        expertise_field: document.getElementById('studioExpertise')?.value || null,
        hobby: document.getElementById('studioHobby')?.value.trim() || null,
        dream: document.getElementById('studioDream')?.value.trim() || null,
        bio: bioValue || null,
        social_platform: socialCheck.platform,
        social_url: socialCheck.url,
        ...(role === 'affiliation'
          ? { company_name: resolvedOrg, institution: resolvedOrg }
          : { institution: resolvedOrg }),
        company_portfolio: role === 'affiliation' ? document.getElementById('studioPortfolio').value.trim() : profile.company_portfolio,
        education_history: role === 'teacher' ? document.getElementById('studioEducation').value.trim() : profile.education_history,
        banner_bg: activeBannerBgKey,
        avatar_border: document.getElementById('studioAvatarBorder')?.value || 'default',
        featured_badges: selectedBadgeIds,
        contributions: userContributions
      };

      const avatarFile = document.getElementById('studioAvatarFile').files[0];
      if (avatarFile) {
        const cleanName = avatarFile.name.replace(/\s+/g, '_');
        const filePath = `avatars/${user.id}/${Date.now()}_${cleanName}`;
        const { error: upErr } = await supabase.storage.from('stoic-papers').upload(filePath, avatarFile, { upsert: true });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from('stoic-papers').getPublicUrl(filePath);
        updates.avatar_url = pub.publicUrl;
      }

      const bannerFile = document.getElementById('studioBannerFile')?.files[0];
      if (bannerFile) {
        const cleanBanner = bannerFile.name.replace(/\s+/g, '_');
        const bannerPath = `banners/${user.id}/${Date.now()}_${cleanBanner}`;
        const { error: bErr } = await supabase.storage.from('stoic-papers').upload(bannerPath, bannerFile, { upsert: true });
        if (bErr) throw bErr;
        const { data: bPub } = supabase.storage.from('stoic-papers').getPublicUrl(bannerPath);
        updates.banner_url = bPub.publicUrl;
      } else if (clearBannerRequested) {
        updates.banner_url = null;
      }

      const { error } = await supabase.from('profiles').update(updates).eq('id', user.id);
      if (error) throw error;

      Object.assign(profile, updates);
      activeBannerUrl = profile.banner_url || '';
      clearBannerRequested = false;
      updateIdCardPreview(profile);
      document.getElementById('memberNameDisplay').textContent = updates.full_name;
      showToast('Profil, ID Card & CV Contributions berhasil disimpan!');

    } catch (err) {
      showToast('Gagal menyimpan perubahan: ' + err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Semua Perubahan Profil & ID Card';
    }
  });

  syncIdCardStudio(profile);

  // =========================================================================
  // 8. REALTIME NOTIFICATION CENTER (DM, INVITATIONS, & CONNECTIONS)
  // =========================================================================
  (async function initNotificationCenter() {
    const uid = user.id;

    const bellWrap = document.createElement('div');
    bellWrap.style.cssText = 'position:fixed; top:16px; right:24px; z-index:9999; font-family:inherit;';
    bellWrap.innerHTML = `
      <button type="button" id="stoicNotifBellBtn" style="position:relative; background:#0f172a; border:1px solid rgba(255,255,255,0.18); color:#f8fafc; width:40px; height:40px; border-radius:999px; cursor:pointer; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 24px rgba(0,0,0,0.5);">
        🔔
        <span id="stoicNotifBadge" style="display:none; position:absolute; top:-4px; right:-4px; background:#ef4444; color:#fff; font-size:10px; font-weight:700; min-width:18px; height:18px; border-radius:999px; align-items:center; justify-content:center; padding:0 4px;">0</span>
      </button>
      <div id="stoicNotifDropdown" style="display:none; position:absolute; right:0; top:48px; width:320px; max-height:400px; overflow-y:auto; background:#0b0d13; border:1px solid rgba(255,255,255,0.16); border-radius:14px; padding:12px; box-shadow:0 18px 40px rgba(0,0,0,0.85);">
        <div style="font-size:12px; font-weight:600; color:#93c5fd; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">NOTIFICATIONS</div>
        <div id="stoicNotifList" style="display:flex; flex-direction:column; gap:8px; font-size:12.5px; color:#cbd5e1;">Memuat...</div>
      </div>
    `;
    document.body.appendChild(bellWrap);

    const bellBtn = document.getElementById('stoicNotifBellBtn');
    const badgeEl = document.getElementById('stoicNotifBadge');
    const dropEl = document.getElementById('stoicNotifDropdown');
    const listEl = document.getElementById('stoicNotifList');

    bellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropEl.style.display = dropEl.style.display === 'none' ? 'block' : 'none';
    });
    document.addEventListener('click', (e) => {
      if (!bellWrap.contains(e.target)) dropEl.style.display = 'none';
    });

    async function refreshNotifications() {
      const [{ data: unreadDms }, { data: pendingInvs }, { data: pendingConns }] = await Promise.all([
        supabase.from('direct_messages').select('id, body, created_at').eq('receiver_id', uid).eq('is_read', false).order('created_at', { ascending: false }).limit(5),
        supabase.from('project_invitations').select('id, proposed_role, projects(title)').eq('user_id', uid).eq('status', 'pending'),
        supabase.from('user_connections').select('id').eq('addressee_id', uid).eq('status', 'pending')
      ]);

      const items = [];
      (pendingInvs || []).forEach(inv => {
        items.push(`<a href="private-chat.html" style="text-decoration:none; color:#f8fafc; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); padding:8px 10px; border-radius:8px; display:block;">📋 Undangan <strong>${(inv.proposed_role || 'TIM').toUpperCase()}</strong> di "${inv.projects?.title || 'Project'}"</a>`);
      });
      (pendingConns || []).forEach(() => {
        items.push(`<a href="private-chat.html" style="text-decoration:none; color:#f8fafc; background:rgba(250,204,21,0.1); border:1px solid rgba(250,204,21,0.3); padding:8px 10px; border-radius:8px; display:block;">🤝 Permintaan koneksi teman baru</a>`);
      });
      (unreadDms || []).forEach(dm => {
        const clean = (dm.body || 'Lampiran file').replace(/^\[[^\]]+\]\n?/, '').slice(0, 65);
        items.push(`<a href="private-chat.html" style="text-decoration:none; color:#e2e8f0; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); padding:8px 10px; border-radius:8px; display:block;">💬 DM Baru: "${clean}..."</a>`);
      });

      const total = items.length;
      badgeEl.style.display = total > 0 ? 'flex' : 'none';
      badgeEl.textContent = total;
      listEl.innerHTML = total > 0 ? items.join('') : '<div style="color:#64748b; text-align:center; padding:12px 0;">Tidak ada notifikasi baru.</div>';
    }

    supabase.channel('dashboard-notif-channel')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `receiver_id=eq.${uid}` }, () => {
        showToast('🔔 Pesan / Undangan Tim baru masuk di Private DM!');
        refreshNotifications();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_invitations', filter: `user_id=eq.${uid}` }, () => {
        refreshNotifications();
      })
      .subscribe();

    await refreshNotifications();
  })();
  const SOCIAL_RULES = {
  instagram: {
    label: 'Instagram',
    placeholder: 'https://www.instagram.com/username',
    domains: ['instagram.com', 'instagr.am']
  },
  linkedin: {
    label: 'LinkedIn',
    placeholder: 'https://www.linkedin.com/in/username',
    domains: ['linkedin.com']
  },
  discord: {
    label: 'Discord',
    placeholder: 'https://discord.com/users/123456789012345678',
    domains: ['discord.com', 'discordapp.com', 'discord.gg']
  },
  github: {
    label: 'GitHub',
    placeholder: 'https://github.com/username',
    domains: ['github.com']
  },
  x: {
    label: 'X (Twitter)',
    placeholder: 'https://x.com/username',
    domains: ['x.com', 'twitter.com']
  },
  facebook: {
    label: 'Facebook',
    placeholder: 'https://www.facebook.com/username',
    domains: ['facebook.com', 'fb.com']
  },
  tiktok: {
    label: 'TikTok',
    placeholder: 'https://www.tiktok.com/@username',
    domains: ['tiktok.com']
  },
  youtube: {
    label: 'YouTube',
    placeholder: 'https://www.youtube.com/@channel',
    domains: ['youtube.com', 'youtu.be']
  },
  threads: {
    label: 'Threads',
    placeholder: 'https://www.threads.net/@username',
    domains: ['threads.net', 'threads.com']
  },
  researchgate: {
    label: 'ResearchGate',
    placeholder: 'https://www.researchgate.net/profile/Nama-Anda',
    domains: ['researchgate.net']
  },
  orcid: {
    label: 'ORCID',
    placeholder: 'https://orcid.org/0000-0000-0000-0000',
    domains: ['orcid.org']
  }
};

// Hitung karakter Bio real-time
const bioInput = document.getElementById('inputCardBio');
const bioCounter = document.getElementById('bioCharCounter');
if (bioInput && bioCounter) {
  bioInput.addEventListener('input', () => {
    if (bioInput.value.length > 100) {
      bioInput.value = bioInput.value.slice(0, 100);
    }
    bioCounter.textContent = `${bioInput.value.length} / 100`;
  });
}

// Tampilkan/sembunyikan kolom URL sesuai dropdown platform
const platformSelect = document.getElementById('selectSocialPlatform');
const urlWrapper = document.getElementById('socialUrlWrapper');
const urlInput = document.getElementById('inputSocialUrl');
const urlLabel = document.getElementById('socialUrlLabel');
const urlHint = document.getElementById('socialUrlHint');

if (platformSelect) {
  platformSelect.addEventListener('change', () => {
    const val = platformSelect.value;
    if (!val || !SOCIAL_RULES[val]) {
      urlWrapper.style.display = 'none';
      urlInput.value = '';
      urlInput.required = false;
      return;
    }
    const rule = SOCIAL_RULES[val];
    urlWrapper.style.display = 'block';
    urlInput.required = true;
    urlLabel.textContent = `URL Profil ${rule.label} *`;
    urlInput.placeholder = rule.placeholder;
    urlHint.textContent = `Pastikan link menggunakan domain ${rule.domains.join(' / ')}`;
  });
}

// Fungsi validasi sebelum menyimpan ke Supabase
function validateSocialAccount() {
  const platform = platformSelect?.value || '';
  const rawUrl = (urlInput?.value || '').trim();

  if (!platform) return { ok: true, platform: null, url: null };
  if (!rawUrl) {
    return { ok: false, message: `Masukkan URL profil ${SOCIAL_RULES[platform].label} kamu terlebih dahulu.` };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, message: 'Format URL tidak valid. Pastikan diawali dengan https://' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { ok: false, message: 'URL harus menggunakan protokol https://' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const allowedDomains = SOCIAL_RULES[platform].domains;
  const isDomainMatch = allowedDomains.some(d => host === d || host.endsWith('.' + d));

  if (!isDomainMatch) {
    return {
      ok: false,
      message: `URL tidak sesuai dengan platform ${SOCIAL_RULES[platform].label}. Gunakan domain ${allowedDomains.join(' atau ')}.`
    };
  }

  return { ok: true, platform, url: parsed.href };
}
});
