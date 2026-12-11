document.addEventListener('DOMContentLoaded', async () => {
  const SUPABASE_URL = 'https://pkhvqhfjxthhrfdldrqq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_GeUb7P-jm3HSKijAl36ZeA_rPb_c9mZ';

  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const authGuardScreen = document.getElementById('authGuardScreen');
  const adminShell = document.getElementById('adminShell');
  const toastEl = document.getElementById('adminToast');

  const showToast = (msg, isError = false) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.className = `topbar-toast ${isError ? 'is-error' : 'is-visible'}`;
    setTimeout(() => {
      toastEl.className = 'topbar-toast';
    }, 3500);
  };

  // 1. PROTEKSI HALAMAN ADMIN (ANTI-STUCK DENGAN TIMEOUT)
  const guardTimeout = setTimeout(() => {
    window.location.replace('home.html');
  }, 6000);

  let session = null;

  try {
    const { data: { session: activeSess }, error: sessErr } = await supabase.auth.getSession();
    session = activeSess;
    if (sessErr || !session || !session.user) {
      clearTimeout(guardTimeout);
      window.location.replace('home.html');
      return;
    }

    const { data: adminProfile, error: roleError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();

    const hasClearance = adminProfile && (
      adminProfile.role === 'admin' ||
      ['council', 'administrator'].includes(adminProfile.classification)
    );

    if (roleError || !hasClearance) {
      clearTimeout(guardTimeout);
      window.location.replace('home.html');
      return;
    }

    clearTimeout(guardTimeout);
    document.getElementById('adminNameDisplay').textContent = adminProfile.full_name || 'Council Admin';
    document.getElementById('adminEmailDisplay').textContent = session.user.email;
    authGuardScreen.style.display = 'none';
    adminShell.style.display = 'grid';
  } catch (err) {
    clearTimeout(guardTimeout);
    console.error('Admin Auth Guard Error:', err);
    window.location.replace('home.html');
    return;
  }

  // 2. NAVIGASI TAB SIDEBAR
  const navTabs = document.querySelectorAll('.nav-tab');
  const sections = document.querySelectorAll('.admin-panel-section');
  const pageHeaderTitle = document.getElementById('pageHeaderTitle');

  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      navTabs.forEach((t) => t.classList.remove('is-active'));
      sections.forEach((s) => s.classList.remove('is-active'));

      tab.classList.add('is-active');
      const targetId = tab.dataset.target;
      document.getElementById(targetId).classList.add('is-active');
      pageHeaderTitle.textContent = tab.textContent.replace(/^\d+\s*/, '');
    });
  });

  // 2B. NAVIGASI SUB-TAB 4 KATEGORI (SPONSORSHIP, SUPPORTSHIP, FELLOWSHIP, BENEFICIARIES)
  const affCatTabs = document.querySelectorAll('.aff-cat-tab');
  const affCatPanels = document.querySelectorAll('.aff-cat-panel');

  affCatTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      affCatTabs.forEach((t) => {
        t.classList.remove('is-active');
        t.style.background = '';
        t.style.color = '';
      });
      affCatPanels.forEach((p) => { p.style.display = 'none'; });

      tab.classList.add('is-active');
      tab.style.background = '#fff';
      tab.style.color = '#050505';
      const targetPanel = document.getElementById(`panel-aff-${tab.dataset.affCat}`);
      if (targetPanel) targetPanel.style.display = 'block';
    });
  });

  // 3. LOAD TELEMETRY, MEMBERS, PUBLICATIONS, & PROJECTS
  let allMembers = [];

  async function loadDashboardData() {
    const { data: analytics } = await supabase
      .from('platform_analytics')
      .select('*')
      .eq('id', 1)
      .single();

    if (analytics) {
      document.getElementById('statVisits').textContent = analytics.total_visits.toLocaleString();
      document.getElementById('statForum').textContent = analytics.forum_posts.toLocaleString();
      document.getElementById('manualForumCount').value = analytics.forum_posts;
    }

    const { data: pubs } = await supabase
      .from('publications')
      .select('*')
      .order('created_at', { ascending: false });

    const pubList = pubs || [];
    const totalReads = pubList.reduce((acc, p) => acc + (p.reads_count || 0), 0);
    const totalDownloads = pubList.reduce((acc, p) => acc + (p.downloads_count || 0), 0);

    document.getElementById('statReads').textContent = totalReads.toLocaleString();
    document.getElementById('statDownloads').textContent = totalDownloads.toLocaleString();
    document.getElementById('pubTotalBadge').textContent = `${pubList.length} ITEMS`;

    renderPublications(pubList);

    const { data: members } = await supabase
      .from('profiles')
      .select('*')
      .order('merit_points', { ascending: false });

    allMembers = members || [];
    renderMembersTable(allMembers);
    renderLeaderboard(allMembers.slice(0, 5));

    const { data: projects } = await supabase
      .from('projects')
      .select('*')
      .order('updated_at', { ascending: false });

    renderProjects(projects || []);
  }

  function renderLeaderboard(topMembers) {
    const container = document.getElementById('leaderboardList');
    if (!topMembers.length) {
      container.innerHTML = '<p class="empty-note">No members registered yet.</p>';
      return;
    }
    container.innerHTML = topMembers.map((m, idx) => `
      <div class="list-item-card">
        <div>
          <strong>#${idx + 1} ${m.full_name}</strong>
          <small>${m.institution} • ${m.rank_title || 'Initiate Member'}</small>
        </div>
        <span class="badge-pill">${m.merit_points || 0} PTS</span>
      </div>
    `).join('');
  }

 function renderMembersTable(list) {
    const tbody = document.getElementById('membersTableBody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-note">No matching members found.</td></tr>';
      return;
    }

    const ranks = [
      'Initiate Member',
      'Associate Researcher',
      'Senior Fellow',
      'Principal Innovator',
      'STOIC Council'
    ];

    tbody.innerHTML = list.map((m) => {
      const isSuspended = m.account_status === 'suspended';
      const displayClass = (m.classification || m.track || 'guest').toUpperCase();
      return `
        <tr style="${isSuspended ? 'opacity: 0.65; background: rgba(239,68,68,0.06);' : ''}">
          <td class="member-cell">
            <strong>${m.full_name}</strong>
            <small>${m.institution}${m.pic_region ? ` • PIC ${m.pic_region}` : ''}</small>
          </td>
          <td>${displayClass}</td>
          <td>
            <input type="number" class="table-input-num" id="pts-${m.id}" value="${m.merit_points || 0}">
          </td>
          <td>
            <select class="table-select" id="rank-${m.id}">
              ${ranks.map(r => `<option value="${r}" ${(m.rank_title || 'Initiate Member') === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </td>
          <td>
            <select class="table-select" id="role-${m.id}">
              <option value="member" ${m.role === 'member' ? 'selected' : ''}>Member</option>
              <option value="admin" ${m.role === 'admin' ? 'selected' : ''}>Admin</option>
            </select>
          </td>
          <td>
            <span class="badge-pill" style="background:${isSuspended ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.18)'}; color:${isSuspended ? '#fca5a5' : '#86efac'};">
              ${isSuspended ? 'SUSPENDED' : 'ACTIVE'}
            </span>
          </td>
          <td>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="save-row-btn" data-id="${m.id}">Update</button>
              <button type="button" class="danger-mini-btn" style="background:${isSuspended ? '#16a34a' : '#d97706'}; color:#fff; border:none;" data-suspend-id="${m.id}" data-current-status="${isSuspended ? 'suspended' : 'active'}">
                ${isSuspended ? 'Unsuspend' : 'Suspend'}
              </button>
              <button type="button" class="danger-mini-btn" data-hibernate-id="${m.id}" data-hibernate-name="${m.full_name}">
                Hibernation
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Tombol Update Merit/Rank/Role
    tbody.querySelectorAll('.save-row-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const points = parseInt(document.getElementById(`pts-${id}`).value, 10) || 0;
        const rank = document.getElementById(`rank-${id}`).value;
        const role = document.getElementById(`role-${id}`).value;

        btn.textContent = '...';
        const { error } = await supabase
          .from('profiles')
          .update({ merit_points: points, rank_title: rank, role })
          .eq('id', id);

        btn.textContent = 'Update';
        if (error) {
          showToast(error.message, true);
        } else {
          showToast('Member merit & clearance updated.');
          await loadDashboardData();
        }
      });
    });

    // Tombol Suspend / Unsuspend Akun
    tbody.querySelectorAll('[data-suspend-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.suspendId;
        const nextStatus = btn.dataset.currentStatus === 'suspended' ? 'active' : 'suspended';
        btn.disabled = true;

        const { error } = await supabase
          .from('profiles')
          .update({ account_status: nextStatus })
          .eq('id', id);

        btn.disabled = false;
        if (error) {
          showToast(error.message, true);
        } else {
          showToast(nextStatus === 'suspended' ? 'Akun di-suspend. Fitur akun dinonaktifkan.' : 'Suspend dicabut. Akun kembali aktif.');
          await loadDashboardData();
        }
      });
    });

    // Tombol Hibernation (Hapus Permanen Profil + Auth agar Register Ulang)
    tbody.querySelectorAll('[data-hibernate-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.hibernateId;
        const name = btn.dataset.hibernateName;
        if (!window.confirm(`HIBERNATION WARNING:\nAkun "${name}" akan dihapus permanen dari sistem dan pengguna wajib melakukan registrasi ulang.\n\nLanjutkan?`)) {
          return;
        }

        btn.disabled = true;
        btn.textContent = '...';

        const { data: ok, error } = await supabase.rpc('hibernate_user_account', {
          p_target_user_id: id
        });

        if (error || !ok) {
          btn.disabled = false;
          btn.textContent = 'Hibernation';
          showToast(error?.message || 'Gagal menjalankan hibernation akun.', true);
        } else {
          showToast(`Akun ${name} telah di-hibernation (dihapus). Pengguna wajib register ulang.`);
          await loadDashboardData();
          await refreshAdminRegistry();
        }
      });
    });
  }

  document.getElementById('memberSearchInput').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    const filtered = allMembers.filter(m =>
      m.full_name.toLowerCase().includes(q) ||
      m.institution.toLowerCase().includes(q) ||
      (m.rank_title || '').toLowerCase().includes(q)
    );
    renderMembersTable(filtered);
  });

  // 4. UPLOAD & KELOLA PUBLIKASI
  function renderPublications(pubs) {
    const managedEl = document.getElementById('publicationsManagedList');
    const overviewEl = document.getElementById('overviewPubList');

    if (!pubs.length) {
      managedEl.innerHTML = '<p class="empty-note">No articles or papers published yet.</p>';
      overviewEl.innerHTML = '<p class="empty-note">No publications uploaded yet.</p>';
      return;
    }

    overviewEl.innerHTML = pubs.slice(0, 4).map(p => `
      <div class="list-item-card">
        <div>
          <strong>${p.title}</strong>
          <small>${p.category} • ${p.author_name}</small>
        </div>
        <span class="badge-pill">${p.reads_count} Reads / ${p.downloads_count} DL</span>
      </div>
    `).join('');

    managedEl.innerHTML = pubs.map(p => `
      <div class="list-item-card">
        <div>
          <strong>${p.title}</strong>
          <small>
            ${p.category} by ${p.author_name}
            ${p.file_url ? `• <a href="${p.file_url}" target="_blank" rel="noopener" style="color:#93c5fd; text-decoration:underline;">Open File ↗</a>` : '• No file attached'}
          </small>
        </div>
        <button type="button" class="danger-mini-btn" data-pub-id="${p.id}">Delete</button>
      </div>
    `).join('');

    managedEl.querySelectorAll('.danger-mini-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.pubId;
        await supabase.from('publications').delete().eq('id', id);
        showToast('Publication removed.');
        loadDashboardData();
      });
    });
  }

  // ENGINE: KONVERSI FILE .DOCX MENJADI STRUCTURED JSON
async function convertDocxToArticleJson(docxFile) {
  const arrayBuffer = await docxFile.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  const parser = new DOMParser();
  const doc = parser.parseFromString(result.value, 'text/html');

  const blocks = [];
  Array.from(doc.body.children).forEach((el) => {
    const tag = el.tagName.toLowerCase();
    const text = el.textContent.trim();

    if (tag === 'h1' || tag === 'h2') {
      if (text) blocks.push({ type: 'heading', level: 2, text });
    } else if (tag === 'h3' || tag === 'h4') {
      if (text) blocks.push({ type: 'heading', level: 3, text });
    } else if (tag === 'blockquote') {
      if (text) blocks.push({ type: 'quote', text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll('li'))
        .map(li => li.innerHTML.trim())
        .filter(Boolean);
      if (items.length) blocks.push({ type: 'list', ordered: tag === 'ol', items });
    } else if (tag === 'p') {
      const img = el.querySelector('img');
      if (img) {
        blocks.push({ type: 'image', src: img.getAttribute('src'), caption: text || '' });
      } else if (text) {
        // Simpan innerHTML agar format bold/italic dari Word tetap terjaga
        blocks.push({ type: 'paragraph', html: el.innerHTML.trim() });
      }
    }
  });

  // Ambil paragraf pertama sebagai auto-excerpt untuk card preview di halaman daftar artikel
  const firstPara = blocks.find(b => b.type === 'paragraph');
  const autoExcerpt = firstPara
    ? firstPara.html.replace(/<[^>]+>/g, '').slice(0, 220) + '...'
    : '';

  return {
    schema_version: '1.0',
    converted_at: new Date().toISOString(),
    excerpt: autoExcerpt,
    blocks
  };
}
// ENGINE 2: BACA FILE PROMPT (.DOCX / .TXT / .MD / .JSON / .XML) -> STRUCTURED JSON
async function convertPromptFileToStructuredJson(file, meta = {}) {
  let rawText = '';
  if (file.name.toLowerCase().endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer });
    rawText = (result.value || '').trim();
  } else {
    rawText = (await file.text()).trim();
  }

  const variableMatches = new Set();
  [/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, /\[\s*([A-Z0-9_]{2,})\s*\]/g, /<([a-zA-Z0-9_-]+)>/g].forEach((regex) => {
    let m;
    while ((m = regex.exec(rawText)) !== null) variableMatches.add(m[1]);
  });

  let parsedContent = rawText;
  let sourceFormat = file.name.split('.').pop()?.toLowerCase() || 'raw_text';
  if ((rawText.startsWith('{') && rawText.endsWith('}')) || (rawText.startsWith('[') && rawText.endsWith(']'))) {
    try {
      parsedContent = JSON.parse(rawText);
      sourceFormat = 'json';
    } catch (_) {}
  }

  return {
    excerpt: rawText.replace(/\s+/g, ' ').slice(0, 180) + (rawText.length > 180 ? '...' : ''),
    jsonObject: {
      schema_version: '1.0',
      type: 'stoic_prompt_schema',
      converted_at: new Date().toISOString(),
      metadata: {
        title: meta.title || '',
        author: meta.author || '',
        ai_model: meta.aiModel || 'Other',
        original_filename: file.name,
        detected_input_format: sourceFormat
      },
      variables: Array.from(variableMatches),
      prompt: typeof parsedContent === 'object' ? parsedContent : { system_instruction: parsedContent }
    }
  };
}

// ENGINE 3: BACA FILE SOURCES APAPUN (KECUALI GAMBAR) -> STRUCTURED JSON
async function convertSourceFileToStructuredJson(file, meta = {}) {
  const lowerName = file.name.toLowerCase();
  const forbiddenExt = /\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?|heic)$/i;
  if (file.type.startsWith('image/') || forbiddenExt.test(lowerName)) {
    throw new Error('Format gambar (PNG/JPG/WEBP/SVG/dll.) tidak diizinkan untuk Sources!');
  }

  let rawText = '';
  if (lowerName.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer });
    rawText = (result.value || '').trim();
  } else {
    rawText = (await file.text()).trim();
  }

  const ext = lowerName.split('.').pop() || 'txt';
  let structuredData = rawText;
  let detectedFormat = ext;

  if (ext === 'json' || ((rawText.startsWith('{') && rawText.endsWith('}')) || (rawText.startsWith('[') && rawText.endsWith(']')))) {
    try {
      structuredData = JSON.parse(rawText);
      detectedFormat = 'json';
    } catch (_) {}
  } else if (ext === 'csv' || ext === 'tsv') {
    const sep = ext === 'tsv' ? '\t' : ',';
    const lines = rawText.split(/\r?\n/).filter(Boolean);
    if (lines.length > 1) {
      const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, ''));
      structuredData = lines.slice(1).map((line) => {
        const vals = line.split(sep).map(v => v.trim().replace(/^"|"$/g, ''));
        const rowObj = {};
        headers.forEach((h, i) => { rowObj[h || `col_${i + 1}`] = vals[i] ?? ''; });
        return rowObj;
      });
      detectedFormat = `${ext}_table`;
    }
  } else if (ext === 'jsonl' || ext === 'ndjson') {
    structuredData = rawText.split(/\r?\n/).filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch (_) { return line; }
    });
    detectedFormat = 'jsonl';
  }

  const excerpt = rawText.replace(/\s+/g, ' ').slice(0, 180) + (rawText.length > 180 ? '...' : '');

  return {
    excerpt,
    jsonObject: {
      schema_version: '1.0',
      type: 'stoic_source_dataset',
      converted_at: new Date().toISOString(),
      metadata: {
        title: meta.title || '',
        author: meta.author || '',
        original_filename: file.name,
        file_size_bytes: file.size,
        detected_format: detectedFormat,
        has_readme: Boolean(meta.hasReadme)
      },
      data: structuredData
    }
  };
}

// TOGGLE FORM DINAMIS (SATU-SATUNYA DEKLARASI)
const pubTypeSelect = document.getElementById('pubType');
const categoryGroup = document.getElementById('categoryGroup');
const pubCategorySelect = document.getElementById('pubCategory');
const summaryGroup = document.getElementById('summaryGroup');
const pubSummaryInput = document.getElementById('pubSummary');
const promptBodyGroup = document.getElementById('promptBodyGroup');
const pubPromptAiModel = document.getElementById('pubPromptAiModel');
const pubPromptFile = document.getElementById('pubPromptFile');
const articleFilesGroup = document.getElementById('articleFilesGroup');
const pubDocxFile = document.getElementById('pubDocxFile');
const pubBibMdFile = document.getElementById('pubBibMdFile');
const sourceFilesGroup = document.getElementById('sourceFilesGroup');
const pubSourceDataFile = document.getElementById('pubSourceDataFile');
const pubSourceReadmeFile = document.getElementById('pubSourceReadmeFile');
const sourceGroup = document.getElementById('sourceGroup');
const pubSourcesLabel = document.getElementById('pubSourcesLabel');
const pubSourcesInput = document.getElementById('pubSources');
const paperFileGroup = document.getElementById('paperFileGroup');
const pubFileLabel = document.getElementById('pubFileLabel');
const pubFileInput = document.getElementById('pubFile');
const pubArticleCoverFile = document.getElementById('pubArticleCoverFile');

function updatePublishFormUI() {
  if (!pubTypeSelect) return;
  const type = pubTypeSelect.value;

  // Reset semua field
  categoryGroup.style.display = 'none';
  pubCategorySelect.required = false;
  summaryGroup.style.display = 'none';
  pubSummaryInput.required = false;
  promptBodyGroup.style.display = 'none';
  pubPromptFile.required = false;
  articleFilesGroup.style.display = 'none';
  pubDocxFile.required = false;
  pubBibMdFile.required = false;
  pubArticleCoverFile.required = false;
  sourceFilesGroup.style.display = 'none';
  pubSourceDataFile.required = false;
  sourceGroup.style.display = 'none';
  pubSourcesInput.required = false;
  paperFileGroup.style.display = 'none';
  pubFileInput.required = false;

  if (type === 'paper') {
    categoryGroup.style.display = 'flex';
    pubCategorySelect.required = true;
    summaryGroup.style.display = 'flex';
    pubSummaryInput.required = true;
    sourceGroup.style.display = 'flex';
    pubSourcesLabel.textContent = 'References / DOI (Opsional)';
    paperFileGroup.style.display = 'flex';
    pubFileLabel.textContent = 'Attach PDF Document *';
    pubFileInput.required = true;
  } else if (type === 'article') {
    articleFilesGroup.style.display = 'block';
    pubDocxFile.required = true;
    pubBibMdFile.required = true;
    pubArticleCoverFile.required = true;
  } else if (type === 'prompt') {
    promptBodyGroup.style.display = 'block';
    pubPromptFile.required = true;
  } else if (type === 'source') {
    sourceFilesGroup.style.display = 'block';
    pubSourceDataFile.required = true;
  }
}

if (pubTypeSelect) {
  pubTypeSelect.addEventListener('change', updatePublishFormUI);
  updatePublishFormUI();
}

// SUBMIT HANDLER
document.getElementById('publishForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('publishSubmitBtn');
  const pubType = pubTypeSelect.value;

  btn.disabled = true;
  btn.textContent = 'Processing & Publishing...';

  const title = document.getElementById('pubTitle').value.trim();
  const category = pubType === 'paper' ? pubCategorySelect.value : 'general';
  const author_name = document.getElementById('pubAuthor').value.trim();
  let summary = pubSummaryInput.value.trim();
  let article_body = null;
  let source_database = pubSourcesInput.value.trim() || null;
  let file_url = null;

  try {
    if (pubType === 'article') {
      if (!pubDocxFile.files.length) throw new Error('File artikel (.docx) wajib diunggah!');
      if (!pubBibMdFile.files.length) throw new Error('File DOI & Bibliography (.md) wajib diunggah!');
      if (!pubArticleCoverFile.files.length) throw new Error('Cover artikel (.png/.jpg/.jpeg) wajib diunggah!');

      const coverFile = pubArticleCoverFile.files[0];
      if (!/\.(png|jpe?g)$/i.test(coverFile.name)) {
        throw new Error('Format cover harus PNG, JPG, atau JPEG!');
      }

      // 1. Upload Cover Image ke Storage
      const coverPath = `article_covers/${Date.now()}_${coverFile.name.replace(/\s+/g, '_')}`;
      const { error: coverUpErr } = await supabase.storage
        .from('stoic-papers')
        .upload(coverPath, coverFile);

      if (coverUpErr) throw new Error(`Gagal upload cover: ${coverUpErr.message}`);

      const { data: coverUrlData } = supabase.storage
        .from('stoic-papers')
        .getPublicUrl(coverPath);
      file_url = coverUrlData.publicUrl;

      // 2. Jalankan Engine DOCX -> JSON (summary otomatis diisi paragraf pertama artikel)
      const articleJson = await convertDocxToArticleJson(pubDocxFile.files[0]);
      article_body = JSON.stringify(articleJson);
      summary = articleJson.excerpt;

      // 3. Baca file DOI & Bibliography .md
      source_database = await pubBibMdFile.files[0].text();
    } else if (pubType === 'prompt') {
      if (!pubPromptFile.files.length) throw new Error('File prompt wajib dilampirkan!');

      const selectedAi = pubPromptAiModel.value;
      const converted = await convertPromptFileToStructuredJson(pubPromptFile.files[0], {
        title,
        author: author_name,
        aiModel: selectedAi
      });

      article_body = JSON.stringify(converted.jsonObject, null, 2);
      summary = converted.excerpt;
      source_database = selectedAi;
    } else if (pubType === 'source') {
      if (!pubSourceDataFile.files.length) throw new Error('File dataset/source wajib dilampirkan!');

      const readmeText = (pubSourceReadmeFile.files && pubSourceReadmeFile.files.length > 0)
        ? (await pubSourceReadmeFile.files[0].text()).trim()
        : null;

      const convertedSource = await convertSourceFileToStructuredJson(pubSourceDataFile.files[0], {
        title,
        author: author_name,
        hasReadme: Boolean(readmeText)
      });

      article_body = JSON.stringify(convertedSource.jsonObject, null, 2);
      summary = convertedSource.excerpt;
      source_database = readmeText;
    } else if (pubType === 'paper') {
      if (pubFileInput.files && pubFileInput.files.length > 0) {
        const file = pubFileInput.files[0];
        const filePath = `paper/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: uploadErr } = await supabase.storage
          .from('stoic-papers')
          .upload(filePath, file);

        if (uploadErr) throw new Error(`Gagal upload file: ${uploadErr.message}`);

        const { data: urlData } = supabase.storage
          .from('stoic-papers')
          .getPublicUrl(filePath);
        file_url = urlData.publicUrl;
      }
    }

    const { error } = await supabase.from('publications').insert({
      title,
      category,
      author_name,
      summary,
      file_url,
      pub_type: pubType,
      article_body,
      source_database
    });

    if (error) throw error;

    e.target.reset();
    updatePublishFormUI();
    showToast(`Berhasil dipublikasikan (${pubType.toUpperCase()})!`);
    loadDashboardData();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Publish to Consortium';
  }
});

  // 5. CURRENT PROJECTS (SEARCH, EDIT, UPLOAD PDF PROGRAM & PREVIEW)
  const projProgressInput = document.getElementById('projProgress');
  const projProgressVal = document.getElementById('projProgressVal');
  if (projProgressInput && projProgressVal) {
    projProgressInput.addEventListener('input', () => {
      projProgressVal.textContent = `${projProgressInput.value}%`;
    });
  }

  const projMapsInput = document.getElementById('projMapsUrl');
  if (projMapsInput) {
    projMapsInput.addEventListener('blur', () => {
      let val = projMapsInput.value.trim();
      if (val && !/^https?:\/\//i.test(val)) {
        projMapsInput.value = 'https://' + val;
      }
    });
  }

  const MAPTILER_KEY = '70VMbWkkaek3zd6LuwYC';
  const mapModal = document.getElementById('mapPickerModal');
  const openMapBtn = document.getElementById('openMapPickerBtn');
  const closeMapBtn = document.getElementById('closeMapPickerBtn');
  const confirmMapBtn = document.getElementById('confirmMapLocationBtn');
  const pickedCoordsLabel = document.getElementById('pickedCoordsLabel');
  const mapSearchInput = document.getElementById('mapSearchInput');
  const mapSearchBtn = document.getElementById('mapSearchBtn');
  const mapSearchResults = document.getElementById('mapSearchResults');

  let leafletMap = null;
  let leafletMarker = null;
  let pickedMapsUrl = '';

  if (openMapBtn && mapModal) {
    openMapBtn.addEventListener('click', () => {
      mapModal.style.display = 'flex';

      setTimeout(() => {
        if (!leafletMap) {
          leafletMap = L.map('leafletMapCanvas').setView([-6.597147, 106.806039], 12);

          const streetLayer = L.tileLayer(`https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`, {
            attribution: '&copy; MapTiler &copy; OpenStreetMap',
            tileSize: 512,
            zoomOffset: -1,
            maxZoom: 20
          }).addTo(leafletMap);

          const hybridLayer = L.tileLayer(`https://api.maptiler.com/maps/hybrid/{z}/{x}/{y}.jpg?key=${MAPTILER_KEY}`, {
            attribution: '&copy; MapTiler &copy; OpenStreetMap',
            tileSize: 512,
            zoomOffset: -1,
            maxZoom: 20
          });

          L.control.layers({
            'Peta Jalan': streetLayer,
            'Satelit + Jalan': hybridLayer
          }).addTo(leafletMap);

          leafletMap.on('click', (e) => {
            const lat = e.latlng.lat.toFixed(6);
            const lng = e.latlng.lng.toFixed(6);
            pickedMapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;

            if (leafletMarker) {
              leafletMarker.setLatLng(e.latlng);
            } else {
              leafletMarker = L.marker(e.latlng).addTo(leafletMap);
            }
            if (pickedCoordsLabel) pickedCoordsLabel.textContent = `Koordinat: ${lat}, ${lng}`;
          });
        } else {
          leafletMap.invalidateSize();
        }
      }, 100);
    });

    closeMapBtn?.addEventListener('click', () => {
      mapModal.style.display = 'none';
    });

    confirmMapBtn?.addEventListener('click', () => {
      if (pickedMapsUrl && projMapsInput) {
        projMapsInput.value = pickedMapsUrl;
      }
      mapModal.style.display = 'none';
    });

    async function searchMapLocation() {
      const query = (mapSearchInput?.value || '').trim();
      if (!query) return;

      mapSearchBtn.disabled = true;
      mapSearchBtn.textContent = '...';

      try {
        // Jalankan pencarian MapTiler & Nominatim (OpenStreetMap) secara bersamaan
        const [mtRes, osmRes] = await Promise.all([
          fetch(`https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${MAPTILER_KEY}&country=id&limit=4`)
            .then(r => r.json())
            .catch(() => ({ features: [] })),
          fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=id&limit=5`)
            .then(r => r.json())
            .catch(() => [])
        ]);

        const osmItems = (osmRes || []).map(item => ({
          name: item.name || item.display_name.split(',')[0],
          full: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon)
        }));

        const mtItems = (mtRes.features || []).map(f => ({
          name: f.text,
          full: f.place_name,
          lat: f.center[1],
          lng: f.center[0]
        }));

        const combined = [...osmItems, ...mtItems];

        if (!combined.length) {
          mapSearchResults.style.display = 'block';
          mapSearchResults.innerHTML = '<div style="padding:10px 16px; font-size:12.5px; color:#94a3b8;">Lokasi tidak ditemukan. Coba cari nama kecamatan/jalan terdekat lalu geser pin manual.</div>';
          return;
        }

        mapSearchResults.style.display = 'block';
        mapSearchResults.innerHTML = combined.map((loc, idx) => `
          <div data-geo-idx="${idx}" style="padding:9px 16px; font-size:12.5px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); color:#e2e8f0;">
            📍 <strong>${loc.name}</strong> <span style="color:#94a3b8;">— ${loc.full}</span>
          </div>
        `).join('');

        mapSearchResults.querySelectorAll('[data-geo-idx]').forEach((itemEl) => {
          itemEl.addEventListener('click', () => {
            const loc = combined[Number(itemEl.dataset.geoIdx)];
            const latFixed = loc.lat.toFixed(6);
            const lngFixed = loc.lng.toFixed(6);

            pickedMapsUrl = `https://www.google.com/maps?q=${latFixed},${lngFixed}`;

            if (leafletMap) {
              leafletMap.setView([loc.lat, loc.lng], 16);
              if (leafletMarker) {
                leafletMarker.setLatLng([loc.lat, loc.lng]);
              } else {
                leafletMarker = L.marker([loc.lat, loc.lng]).addTo(leafletMap);
              }
            }

            if (pickedCoordsLabel) {
              pickedCoordsLabel.textContent = `${loc.name} (${latFixed}, ${lngFixed})`;
            }
            mapSearchResults.style.display = 'none';
          });
        });
      } catch (err) {
        console.error('Geocoding error:', err);
      } finally {
        mapSearchBtn.disabled = false;
        mapSearchBtn.textContent = '🔍 Cari';
      }
    }

    mapSearchBtn?.addEventListener('click', searchMapLocation);
    mapSearchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchMapLocation();
      }
    });
  }
  const editProjectIdInput = document.getElementById('editProjectId');
  const cancelEditProjBtn = document.getElementById('cancelEditProjBtn');
  const projSubmitBtn = document.getElementById('projSubmitBtn');
  const projectFormHeader = document.getElementById('projectFormHeader');
  const projectEntryTypeSel = document.getElementById('projectEntryType');
  const projTitleLabel = document.getElementById('projTitleLabel');

  function getEntryTypeDisplayName(val) {
    if (val === 'contingent') return 'Contingent';
    if (val === 'community') return 'Program Masyarakat';
    return 'Project';
  }

  function syncEntryTypeUI() {
    if (!projectEntryTypeSel || editProjectIdInput.value) return;
    const labelName = getEntryTypeDisplayName(projectEntryTypeSel.value);
    projectFormHeader.textContent = `Add / Update ${labelName}`;
    if (projTitleLabel) projTitleLabel.textContent = `${labelName} Title`;
    projSubmitBtn.textContent = `Publish New ${labelName}`;
  }

  if (projectEntryTypeSel) {
    projectEntryTypeSel.addEventListener('change', syncEntryTypeUI);
    syncEntryTypeUI();
  }

  let allProjectsCache = [];

 function resetProjectFormMode() {
    document.getElementById('projectForm').reset();
    editProjectIdInput.value = '';
    projProgressVal.textContent = '50%';
    cancelEditProjBtn.style.display = 'none';
    syncEntryTypeUI();
  }

  cancelEditProjBtn.addEventListener('click', resetProjectFormMode);

  function loadProjectIntoForm(pr) {
    editProjectIdInput.value = pr.id;
    if (projectEntryTypeSel) projectEntryTypeSel.value = pr.entry_type || 'project';
    document.getElementById('projTitle').value = pr.title || '';
    document.getElementById('projStatus').value = pr.status || 'In Progress';
    document.getElementById('projResearchers').value = pr.researchers || '';
    document.getElementById('projEstCompletion').value = pr.est_completion || '';
    document.getElementById('projFunding').value = pr.funding_need || '$0 USD';
    document.getElementById('projBase').value = pr.base_location || '';
    document.getElementById('projMapsUrl').value = pr.google_maps_url || '';
    document.getElementById('projAffiliations').value = pr.affiliations || pr.affiliation_name || '';
    document.getElementById('projFigCaption').value = pr.fig_caption || '';
    projProgressInput.value = pr.progress ?? 50;
    projProgressVal.textContent = `${pr.progress ?? 50}%`;

    projectFormHeader.textContent = `Editing: ${pr.title}`;
    projSubmitBtn.textContent = 'Save Changes to Project';
    cancelEditProjBtn.style.display = 'inline-block';
    document.getElementById('projectForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderProjects(projects) {
    allProjectsCache = projects;
    renderFilteredProjects(projects);
  }

  function renderFilteredProjects(projects) {
    const listEl = document.getElementById('projectsManagedList');
    if (!projects.length) {
      listEl.innerHTML = '<p class="empty-note">No matching entries found.</p>';
      return;
    }

    listEl.innerHTML = projects.map(pr => {
      const typeBadge = getEntryTypeDisplayName(pr.entry_type || 'project').toUpperCase();
      return `
        <div class="list-item-card">
          <div>
            <strong>${pr.title} <span style="color:#93c5fd;">[${typeBadge}]</span> (${pr.progress}%)</strong>
            <small>Partisipan: ${pr.researchers || '-'} • Est: ${pr.est_completion || '-'} • Biaya: ${pr.funding_need || '-'}</small>
          </div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="save-row-btn" data-edit-proj-id="${pr.id}">Edit</button>
            <button type="button" class="danger-mini-btn" data-proj-id="${pr.id}">Remove</button>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-edit-proj-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = allProjectsCache.find(p => p.id === btn.dataset.editProjId);
        if (target) loadProjectIntoForm(target);
      });
    });

    listEl.querySelectorAll('[data-proj-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await supabase.from('projects').delete().eq('id', btn.dataset.projId);
        showToast('Project removed.');
        loadDashboardData();
      });
    });
  }

  const projectSearchInputEl = document.getElementById('projectSearchInput');
  if (projectSearchInputEl) {
    projectSearchInputEl.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      if (!q) {
        renderFilteredProjects(allProjectsCache);
        return;
      }

      const filtered = allProjectsCache.filter(pr =>
        (pr.title || '').toLowerCase().includes(q) ||
        (pr.researchers || '').toLowerCase().includes(q) ||
        (pr.base_location || '').toLowerCase().includes(q)
      );
      renderFilteredProjects(filtered);
    });
  }

  document.getElementById('projectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    projSubmitBtn.disabled = true;
    projSubmitBtn.textContent = 'Saving...';

    const editId = editProjectIdInput.value;

    try {
      const pdfInput = document.getElementById('projProgramPdf');
      const budgetPdfInput = document.getElementById('projBudgetPdf');
      const imgInput = document.getElementById('projPreviewImg');
      let readme_url = null;
      let budget_url = null;
      let preview_image_url = null;

      // 1. Upload File PDF Program ke bucket stoic-papers
      if (pdfInput && pdfInput.files.length > 0) {
        const pdfFile = pdfInput.files[0];
        const pdfPath = `program_pdfs/${Date.now()}_${pdfFile.name.replace(/\s+/g, '_')}`;
        const { error: pdfErr } = await supabase.storage
          .from('stoic-papers')
          .upload(pdfPath, pdfFile);

        if (pdfErr) throw new Error(`Gagal upload PDF Program: ${pdfErr.message}`);

        const { data: pdfUrlData } = supabase.storage
          .from('stoic-papers')
          .getPublicUrl(pdfPath);
        readme_url = pdfUrlData.publicUrl;
      }

      // 2. Upload File PDF Anggaran ke bucket stoic-papers
      if (budgetPdfInput && budgetPdfInput.files.length > 0) {
        const bFile = budgetPdfInput.files[0];
        const bPath = `budget_pdfs/${Date.now()}_${bFile.name.replace(/\s+/g, '_')}`;
        const { error: bErr } = await supabase.storage
          .from('stoic-papers')
          .upload(bPath, bFile);

        if (bErr) throw new Error(`Gagal upload PDF Anggaran: ${bErr.message}`);

        const { data: bUrlData } = supabase.storage
          .from('stoic-papers')
          .getPublicUrl(bPath);
        budget_url = bUrlData.publicUrl;
      }

      // 3. Upload Gambar Preview ke bucket stoic-papers
      if (imgInput && imgInput.files.length > 0) {
        const file = imgInput.files[0];
        const filePath = `project_previews/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { error: uploadErr } = await supabase.storage
          .from('stoic-papers')
          .upload(filePath, file);

        if (uploadErr) throw new Error(`Gagal upload Gambar Preview: ${uploadErr.message}`);

        const { data: urlData } = supabase.storage
          .from('stoic-papers')
          .getPublicUrl(filePath);
        preview_image_url = urlData.publicUrl;
      }

      const selectedAff = document.getElementById('projAffiliations')?.value || '';
      const baseEl = document.getElementById('projBase');
      const mapsUrlVal = document.getElementById('projMapsUrl')?.value.trim() || '';
      const pickedLabelText = pickedCoordsLabel?.textContent || '';
      const resolvedBaseLocation = (baseEl && baseEl.value.trim())
        || (pickedLabelText && !pickedLabelText.includes('Belum ada') ? pickedLabelText : '')
        || mapsUrlVal
        || 'Indonesia';

      const payload = {
        entry_type: projectEntryTypeSel ? projectEntryTypeSel.value : 'project',
        title: document.getElementById('projTitle').value.trim(),
        status: document.getElementById('projStatus').value,
        researchers: document.getElementById('projResearchers').value.trim(),
        est_completion: document.getElementById('projEstCompletion').value.trim(),
        funding_need: document.getElementById('projFunding').value.trim(),
        base_location: resolvedBaseLocation,
        google_maps_url: mapsUrlVal || null,
        affiliations: selectedAff,
        affiliation_name: selectedAff,
        fig_caption: document.getElementById('projFigCaption')?.value.trim() || null,
        progress: parseInt(projProgressInput.value, 10),
        updated_at: new Date().toISOString()
      };

      if (readme_url) payload.readme_url = readme_url;
      if (budget_url) payload.budget_url = budget_url;
      if (preview_image_url) payload.preview_image_url = preview_image_url;

      let error;
      if (editId) {
        ({ error } = await supabase.from('projects').update(payload).eq('id', editId));
      } else {
        ({ error } = await supabase.from('projects').insert(payload));
      }

      if (error) throw error;

      resetProjectFormMode();
      showToast(editId ? 'Entry updated successfully!' : 'New entry published!');
      loadDashboardData();
    } catch (err) {
      console.error('Save project/contingent error:', err);
      showToast(err.message || 'Gagal menyimpan data.', true);
    } finally {
      projSubmitBtn.disabled = false;
      if (!editProjectIdInput.value) {
        syncEntryTypeUI();
      } else {
        projSubmitBtn.textContent = 'Save Changes to Project';
      }
    }
  });

  // 6. CHANGE COMMIT MAIL INBOX
  async function loadCommitsInbox() {
    const [{ data: commits }, { data: allInvites }, { data: allForumRooms }] = await Promise.all([
      supabase
        .from('project_commits')
        .select('*')
        .in('status', ['pending', 'inprocess', 'discussed'])
        .order('created_at', { ascending: false }),
      supabase
        .from('project_invitations')
        .select('id, project_id, message, proposed_role, status'),
      supabase
        .from('forum_rooms')
        .select('id, title, binding_project, vibe, creator_name')
    ]);

    const listEl = document.getElementById('commitsInboxList');
    const badgeEl = document.getElementById('commitCountBadge');
    const pendingList = commits || [];
    const invitesList = allInvites || [];
    const roomsList = allForumRooms || [];

    const findRelatedForums = (commitItem) => {
      const pTitle = (commitItem.project_title || '').trim().toLowerCase();
      const pId = commitItem.project_id ? String(commitItem.project_id) : '';
      return roomsList.filter(r => {
        const bp = (r.binding_project || '').trim().toLowerCase();
        const rTitle = (r.title || '').trim().toLowerCase();
        return (
          (pId && bp === pId) ||
          (pTitle && (bp === pTitle || bp.includes(pTitle) || rTitle.includes(pTitle)))
        );
      });
    };

    if (badgeEl) badgeEl.textContent = `${pendingList.length} QUEUE`;
    if (!listEl) return;

    if (!pendingList.length) {
      listEl.innerHTML = '<p class="empty-note">No pending commits from researchers.</p>';
      return;
    }

    listEl.innerHTML = pendingList.map(c => {
      const targetType = (c.target_type || 'project').toLowerCase();
      const isTrackCommit = ['project', 'program', 'contingent'].includes(targetType);

      const relatedInvites = isTrackCommit
        ? invitesList.filter(inv =>
            inv.message === `COMMIT:${c.id}` ||
            (c.project_id && String(inv.project_id) === String(c.project_id))
          )
        : [];

      const relatedForums = isTrackCommit ? findRelatedForums(c) : [];
      const unacceptedInvites = relatedInvites.filter(inv => inv.status !== 'accepted');
      const isWaitingTeamAcc = isTrackCommit && (
        c.status === 'inprocess' ||
        unacceptedInvites.length > 0
      );

      const targetBadge = `${targetType.toUpperCase()} • ${(c.action_mode || 'update').toUpperCase()} • ${c.status.toUpperCase()}`;
      const changesPreview = Object.entries(c.proposed_changes || {})
        .filter(([k]) => !['candidate_researchers', 'participants', 'candidate_leader_id'].includes(k))
        .map(([k, v]) => k.includes('url') ? `<b>${k}:</b> <a href="${v}" target="_blank" style="color:#93c5fd;">Attached File ↗</a>` : `<b>${k}:</b> ${v}`)
        .join(' • ');

      const accBtnHtml = isWaitingTeamAcc
        ? `<button type="button" class="save-row-btn" disabled style="opacity:0.45; cursor:not-allowed; background:#334155; color:#94a3b8;" title="Menunggu seluruh calon ketua dan anggota klik Agree di DM">
             Waiting Team ACC (${unacceptedInvites.length || 'Pending'})
           </button>`
        : `<button type="button" class="save-row-btn" data-acc-commit="${c.id}">ACC &amp; Apply</button>`;

      const delForumBtnHtml = relatedForums.length > 0
        ? `<button type="button" class="danger-mini-btn" style="background:rgba(245,158,11,0.18); color:#fcd34d; border:1px solid rgba(245,158,11,0.4);" data-del-commit-forum="${c.id}">Delete Forum (${relatedForums.length})</button>`
        : '';

      return `
        <div class="list-item-card" style="flex-direction: column; align-items: stretch; gap: 8px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <span class="badge-pill" style="margin-bottom:4px; display:inline-block;">${targetBadge}</span>
              <strong style="display:block;">${c.project_title}</strong>
              <small>By: ${c.submitted_by}</small>
              <small style="display:block; color:#fde047; margin-top:2px;">Reason: "${c.reason || c.commit_message}"</small>
              ${relatedForums.length ? `<small style="display:block; color:#7dd3fc; margin-top:2px;">Forum Diskusi Terkait: ${relatedForums.map(f => f.title).join(', ')}</small>` : ''}
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${accBtnHtml}
              ${delForumBtnHtml}
              <button type="button" class="danger-mini-btn" data-reject-commit="${c.id}">Reject</button>
            </div>
          </div>
          <div style="font-size:0.78rem; color:#cbd5e1; background:rgba(255,255,255,0.04); padding:8px 10px; border-radius:6px;">
            ${changesPreview}
          </div>
        </div>
      `;
    }).join('');

    // Helper hapus semua forum yang terkait dengan commit (termasuk forum diskusi calon ketua & anggota)
    async function discardRelatedForumsForCommit(commitItem) {
      const matched = findRelatedForums(commitItem);
      if (!matched.length) return 0;
      const roomIds = matched.map(r => r.id);
      await supabase.from('forum_room_messages').delete().in('room_id', roomIds);
      await supabase.from('forum_rooms').delete().in('id', roomIds);
      return roomIds.length;
    }

    // Handler Delete Forum langsung dari Tab Commit
    listEl.querySelectorAll('[data-del-commit-forum]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const c = pendingList.find(item => item.id === btn.dataset.delCommitForum);
        if (!c) return;
        if (!window.confirm(`Hapus semua forum diskusi yang terkait dengan "${c.project_title}"?`)) return;

        btn.disabled = true;
        const removedCount = await discardRelatedForumsForCommit(c);
        showToast(`${removedCount} forum terkait "${c.project_title}" telah dihapus.`);
        await loadCommitsInbox();
      });
    });

    // Handler ACC & Apply
    listEl.querySelectorAll('[data-acc-commit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const c = pendingList.find(item => item.id === btn.dataset.accCommit);
        if (!c) return;

        const targetType = (c.target_type || 'project').toLowerCase();
        if (['project', 'program', 'contingent'].includes(targetType)) {
          const { data: freshInvs } = await supabase
            .from('project_invitations')
            .select('status')
            .or(`message.eq.COMMIT:${c.id}${c.project_id ? `,project_id.eq.${c.project_id}` : ''}`);

          const stillPending = (freshInvs || []).some(i => i.status !== 'accepted');
          if (c.status === 'inprocess' || stillPending) {
            showToast('Belum bisa ACC: Calon ketua dan seluruh anggota harus klik Agree terlebih dahulu.', true);
            await loadCommitsInbox();
            return;
          }
        }

        btn.disabled = true;
        btn.textContent = 'Applying...';

        const actionMode = c.action_mode || 'update';
        const recordId = c.target_record_id || c.project_id;
        let applyError = null;

        if (['project', 'program', 'contingent'].includes(targetType)) {
          const rawChanges = { ...(c.proposed_changes || {}) };
          const candidateLeaderId = rawChanges.candidate_leader_id || null;
          const candidateLeaderName = rawChanges.candidate_leader_name || null;
          const candidateResearchers = Array.isArray(rawChanges.candidate_researchers) ? rawChanges.candidate_researchers : [];

          delete rawChanges.candidate_leader_id;
          delete rawChanges.candidate_leader_name;
          delete rawChanges.candidate_researchers;
          delete rawChanges.participants;

          const payload = {
            ...rawChanges,
            ...(candidateLeaderId ? { leader_id: candidateLeaderId, leader_name: candidateLeaderName } : {}),
            ...(candidateResearchers.length ? { researchers: candidateResearchers.map(r => r.full_name).join(', ') } : {}),
            updated_at: new Date().toISOString()
          };

          if (actionMode === 'new' || !recordId) {
            const { data: createdProj, error: insErr } = await supabase
              .from('projects')
              .insert(payload)
              .select()
              .single();
            applyError = insErr;

            if (!insErr && createdProj) {
              const memberRows = candidateResearchers.map(r => ({
                project_id: createdProj.id,
                user_id: r.id,
                member_role: String(r.id) === String(candidateLeaderId) ? 'leader' : 'member'
              }));
              if (memberRows.length) {
                await supabase.from('project_members').upsert(memberRows, { onConflict: 'project_id,user_id' });
              }
              await supabase
                .from('project_invitations')
                .update({ project_id: createdProj.id })
                .eq('message', `COMMIT:${c.id}`);
            }
          } else {
            ({ error: applyError } = await supabase.from('projects').update(payload).eq('id', recordId));
          }
        } else {
          const payload = { ...c.proposed_changes };
          if (actionMode === 'new' || !recordId) {
            ({ error: applyError } = await supabase.from('publications').insert(payload));
          } else {
            ({ error: applyError } = await supabase.from('publications').update(payload).eq('id', recordId));
          }
        }

        if (applyError) {
          showToast(applyError.message, true);
          btn.disabled = false;
          btn.textContent = 'ACC & Apply';
          return;
        }

        await supabase
          .from('project_commits')
          .update({ status: 'approved' })
          .eq('id', c.id);

        showToast(`Approved & applied: "${c.project_title}"`);
        await loadDashboardData();
        await loadCommitsInbox();
      });
    });

    // Handler Reject Commit -> Otomatis Discard & Hapus Forum Terkait + Batalkan Undangan Tim
    listEl.querySelectorAll('[data-reject-commit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const c = pendingList.find(item => item.id === btn.dataset.rejectCommit);
        if (!c) return;
        if (!window.confirm(`Tolak commit "${c.project_title}"? Seluruh forum diskusi terkait proyek/program/kontingen ini juga akan ikut di-discard.`)) return;

        btn.disabled = true;

        await supabase
          .from('project_commits')
          .update({ status: 'rejected' })
          .eq('id', c.id);

        // Discard forum terkait (termasuk forum diskusi calon ketua & calon anggota)
        const discardedForums = await discardRelatedForumsForCommit(c);

        // Batalkan undangan tim & tandai draft project sebagai discarded jika ada
        await supabase
          .from('project_invitations')
          .update({ status: 'rejected', reject_reason: 'Commit ditolak Admin' })
          .or(`message.eq.COMMIT:${c.id}${c.project_id ? `,project_id.eq.${c.project_id}` : ''}`);

        if (c.project_id) {
          await supabase
            .from('projects')
            .update({ approval_stage: 'discarded', status: 'Discarded' })
            .eq('id', c.project_id);
        }

        showToast(`Commit ditolak${discardedForums ? ` & ${discardedForums} forum diskusi terkait ikut di-discard` : ''}.`);
        await loadDashboardData();
        await loadCommitsInbox();
      });
    });
  }
  // 8. COUNCIL EMAIL WHITELIST & TELEMETRY
  async function loadInvites() {
    const { data: invites } = await supabase
      .from('council_invites')
      .select('*')
      .order('created_at', { ascending: false });

    const listEl = document.getElementById('invitesManagedList');
    if (!listEl) return;

    if (!invites || !invites.length) {
      listEl.innerHTML = '<p class="empty-note">No council emails whitelisted yet.</p>';
      return;
    }

    listEl.innerHTML = invites.map(inv => `
      <div class="list-item-card">
        <div>
          <strong>${inv.email}</strong>
          <small>Code: <code style="color:#86efac;">${inv.access_code}</code> • ${inv.is_used ? 'Claimed (Active Admin)' : 'Pending Registration'}</small>
        </div>
        <button type="button" class="danger-mini-btn" data-inv-id="${inv.id}">Revoke</button>
      </div>
    `).join('');

    listEl.querySelectorAll('.danger-mini-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        await supabase.from('council_invites').delete().eq('id', btn.dataset.invId);
        showToast('Invitation removed.');
        loadInvites();
      });
    });
  }

  const inviteAdminForm = document.getElementById('inviteAdminForm');
  if (inviteAdminForm) {
    inviteAdminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('inviteEmailInput').value.trim().toLowerCase();
      const randomSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
      const generatedCode = `STOIC-${randomSuffix}`;

      const { error } = await supabase
        .from('council_invites')
        .upsert({ email, access_code: generatedCode, is_used: false }, { onConflict: 'email' });

      if (error) {
        showToast(error.message, true);
      } else {
        e.target.reset();
        showToast(`Whitelisted! Code for ${email}: ${generatedCode}`);
        loadInvites();
      }
    });
  }

  document.getElementById('telemetryOverrideForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const forumPosts = parseInt(document.getElementById('manualForumCount').value, 10) || 0;
    const { error } = await supabase
      .from('platform_analytics')
      .update({ forum_posts: forumPosts })
      .eq('id', 1);

    if (error) {
      showToast(error.message, true);
    } else {
      showToast('Telemetry counters synchronized.');
      loadDashboardData();
    }
  });

  // 9. CREDENTIAL KEY ISSUER & MERIT REGISTRY
  const KEY_NAMES = {
    council: 'Masterkey',
    administrator: 'Mandate Key',
    member: 'Member Code',
    teacher: 'Mentor Code',
    affiliation: 'Access Code'
  };

  async function refreshAdminRegistry() {
    const { data: codes } = await supabase
      .from('access_codes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    const listEl = document.getElementById('issuedCodesList');
    if (listEl) {
      const pendingApplicants = allMembers.filter(m => m.verification_status === 'pending' && m.requested_classification);
      const pendingHtml = pendingApplicants.length
        ? '<strong style="display:block; margin-bottom:8px; color:#fcd34d;">Pengajuan Klasifikasi Masuk (Menunggu Kode Verifikasi):</strong>' +
          pendingApplicants.map(p => `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 12px; margin-bottom:8px; background:rgba(252,211,77,0.06); border:1px solid rgba(252,211,77,0.25); border-radius:8px;">
              <div>
                <strong>${p.full_name}</strong> (${p.pic_region ? `Region ${p.pic_region} — PIC Sekolah: ` : ''}${p.institution}) → Ajukan: <span style="color:#fcd34d;">${p.requested_classification.toUpperCase()}</span>
                ${p.verification_doc_url ? ` • <a href="${p.verification_doc_url}" target="_blank" style="color:#93c5fd; text-decoration:underline;">Cek Dokumen PDF ↗</a>` : ' • Tanpa PDF'}
              </div>
              <button type="button" class="save-row-btn" data-prefill-class="${p.requested_classification}" data-prefill-email="${p.email || ''}" data-prefill-userid="${p.id}">Siapkan Kode</button>
            </div>
          `).join('')
        : '';

      const historyHtml = (!codes || !codes.length)
        ? '<p class="empty-note">Belum ada kode verifikasi yang diterbitkan.</p>'
        : '<strong style="display:block; margin-top:12px; margin-bottom:8px; color:#fff;">Riwayat Kode Verifikasi Terbaru:</strong>' + codes.map(c => `
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:8px 12px; border-bottom:1px solid rgba(255,255,255,0.06);">
            <span><strong>[${c.target_classification.toUpperCase()}]</strong> ${c.key_type}: <code style="color:#fcd34d;">${c.code_value}</code> ${c.assigned_email ? `(${c.assigned_email})` : ''}</span>
            <span>
              ${c.document_url ? `<a href="${c.document_url}" target="_blank" style="color:#93c5fd; margin-right:10px;">Lihat PDF ↗</a>` : ''}
              <span style="color:${c.status === 'used' ? '#94a3b8' : '#86efac'};">${c.status.toUpperCase()}</span>
            </span>
          </div>
        `).join('');

      listEl.innerHTML = pendingHtml + historyHtml;

      listEl.querySelectorAll('[data-prefill-class]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const emailInput = document.getElementById('issueTargetEmail');
          document.getElementById('issueClassSelect').value = btn.dataset.prefillClass;

          let targetEmail = btn.dataset.prefillEmail || '';
          if (!targetEmail && btn.dataset.prefillUserid) {
            const { data: fetchedEmail } = await supabase.rpc('get_user_email_for_admin', {
              p_user_id: btn.dataset.prefillUserid
            });
            if (fetchedEmail) targetEmail = fetchedEmail;
          }

          emailInput.value = targetEmail;
          emailInput.dataset.targetUserId = btn.dataset.prefillUserid || '';
          const matchedProfile = allMembers.find(m => m.id === btn.dataset.prefillUserid);
          if (matchedProfile && targetEmail) matchedProfile.email = targetEmail;

          emailInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          emailInput.focus();
          showToast(
            targetEmail
              ? `Form disiapkan untuk ${targetEmail} (${btn.dataset.prefillClass.toUpperCase()}).`
              : `Email pendaftar tidak ditemukan, silakan ketik manual.`
          );
        });
      });
    }

    const selEl = document.getElementById('meritMemberSelect');
    if (selEl && allMembers.length) {
      selEl.innerHTML = allMembers.map(u => `
        <option value="${u.id}">${u.full_name} [${(u.classification || 'guest').toUpperCase()}] — ${u.merit_points || 0} PTS</option>
      `).join('');
    }
  }

  async function loadIncomingMeritCommits() {
    const listEl = document.getElementById('incomingMeritCommitsList');
    const badgeEl = document.getElementById('meritCommitBadge');
    if (!listEl) return;

    const { data: reports } = await supabase
      .from('merit_commits')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    const pending = reports || [];
    if (badgeEl) badgeEl.textContent = `${pending.length} PENDING`;

    if (!pending.length) {
      listEl.innerHTML = '<p class="empty-note">Tidak ada antrean merit commit dari PIC.</p>';
      return;
    }

    listEl.innerHTML = pending.map(r => `
      <div class="list-item-card" style="flex-direction: column; align-items: stretch; gap: 8px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div>
            <span class="badge-pill" style="margin-bottom:4px; display:inline-block;">REGION: ${r.region.toUpperCase()} • +${r.proposed_points} PTS</span>
            <strong style="display:block;">${r.member_name}</strong>
            <small>Dilaporkan oleh: ${r.submitted_by_name}</small>
            <small style="display:block; color:#fde047; margin-top:4px;">Empiric Reason: "${r.empiric_reason}"</small>
            <small style="display:block; margin-top:4px;"><a href="${r.evidence_pdf_url}" target="_blank" rel="noopener" style="color:#93c5fd; text-decoration:underline;">Buka Bukti PDF ↗</a></small>
          </div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="save-row-btn" data-acc-merit="${r.id}">ACC (+${r.proposed_points} PTS)</button>
            <button type="button" class="danger-mini-btn" data-rej-merit="${r.id}">Reject</button>
          </div>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-acc-merit]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const item = pending.find(x => x.id === btn.dataset.accMerit);
        if (!item) return;

        btn.disabled = true;
        const { data: prof } = await supabase.from('profiles').select('merit_points').eq('id', item.member_id).single();
        const updatedPts = (prof?.merit_points || 0) + item.proposed_points;

        await supabase.from('profiles').update({ merit_points: updatedPts }).eq('id', item.member_id);
        await supabase.from('merit_transactions').insert({
          user_id: item.member_id,
          points_delta: item.proposed_points,
          reason: `[PIC ${item.region}] ${item.empiric_reason}`,
          awarded_by: session.user.id
        });
        await supabase.from('merit_commits').update({ status: 'approved' }).eq('id', item.id);

        showToast(`Disetujui! +${item.proposed_points} PTS ditambahkan ke ${item.member_name}.`);
        await loadDashboardData();
        await loadIncomingMeritCommits();
      });
    });

    listEl.querySelectorAll('[data-rej-merit]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await supabase.from('merit_commits').update({ status: 'rejected' }).eq('id', btn.dataset.rejMerit);
        showToast('Merit commit ditolak.');
        await loadIncomingMeritCommits();
      });
    });
  }

  document.getElementById('issueCodeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cls = document.getElementById('issueClassSelect').value;
    const emailInput = document.getElementById('issueTargetEmail');
    const email = emailInput.value.trim() || null;
    const custom = document.getElementById('issueCustomCode').value.trim();
    const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
    const codeVal = custom || `STOIC-${cls.slice(0, 3).toUpperCase()}-${randomPart}`;

    const { error } = await supabase.from('access_codes').insert({
      target_classification: cls,
      key_type: KEY_NAMES[cls],
      code_value: codeVal,
      assigned_email: email,
      status: 'issued'
    });

    if (error) {
      if (error.code === '23505') {
        showToast(`Kode "${codeVal}" sudah pernah dipakai. Kosongkan Custom Code atau gunakan kode lain.`, true);
      } else {
        showToast(error.message, true);
      }
      return;
    }

    let recipientId = emailInput.dataset.targetUserId || null;
    if (!recipientId && email) {
      const matched = allMembers.find(
        m => (m.email || '').toLowerCase() === email.toLowerCase()
      );
      if (matched) recipientId = matched.id;
    }

    let dmStatusText = '';
    if (recipientId) {
    const { data: { session: activeSession } } = await supabase.auth.getSession();
    const senderUid = activeSession?.user?.id || null;

    const { error: dmErr } = await supabase.from('direct_messages').insert({
      sender_id: senderUid,
      receiver_id: recipientId,
      body: `[STOIC CREDENTIAL — ${cls.toUpperCase()}]\nPengajuan klasifikasi Anda telah disetujui.\n\n${KEY_NAMES[cls]} Anda:\n${codeVal}\n\nSalin kode di atas lalu masukkan pada Kartu Profil Anda di halaman Portal untuk mengaktifkan akun.`,
      code_value: codeVal,
      is_read: false
    });
    dmStatusText = dmErr
      ? ` (Gagal kirim DM: ${dmErr.message})`
      : ' & langsung terkirim ke Private Chat pengaju!';
  }

    document.getElementById('issuedCodeOutput').innerHTML =
      `${KEY_NAMES[cls]} berhasil dibuat: <strong>${codeVal}</strong>${dmStatusText}`;
    delete emailInput.dataset.targetUserId;
    e.target.reset();
    refreshAdminRegistry();
  });

  document.getElementById('awardMeritForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userId = document.getElementById('meritMemberSelect').value;
    const delta = parseInt(document.getElementById('meritDeltaInput').value, 10);
    const reason = document.getElementById('meritReasonInput').value.trim();

    const { data: prof } = await supabase.from('profiles').select('merit_points').eq('id', userId).single();
    const newTotal = Math.max(0, (prof?.merit_points || 0) + delta);

    const { error } = await supabase.from('profiles').update({ merit_points: newTotal }).eq('id', userId);
    if (error) {
      showToast(error.message, true);
      return;
    }

    await supabase.from('merit_transactions').insert({
      user_id: userId,
      points_delta: delta,
      reason,
      awarded_by: session.user.id
    });

    showToast(`Merit diperbarui menjadi ${newTotal} PTS.`);
    e.target.reset();
    await loadDashboardData();
  });

  // 10. MAINTENANCE FINANCIAL REPORT & AFFILIATION BIND (SEARCH -> AUTO-FILL)
async function loadFinancialMaintenance() {
  let registeredCompanies = [];

  async function fetchAffiliatedCompanies() {
    const categories = ['sponsorship', 'supportship', 'fellowship', 'beneficiaries'];
    const { data, error } = await supabase
      .from('affiliated_companies')
      .select('*')
      .order('company_name', { ascending: true });

    if (error) {
      categories.forEach((cat) => {
        const listEl = document.getElementById(`list-aff-${cat}`);
        if (listEl) {
          listEl.innerHTML = `<p class="empty-note" style="color:#fca5a5;">Gagal memuat data: ${error.message}</p>`;
        }
      });
      showToast(`Registry error: ${error.message}`, true);
      return;
    }

    registeredCompanies = data || [];

    // Isi dropdown Afiliasi di Tab 04 (Projects) dengan label kategori
    const projAffSelect = document.getElementById('projAffiliations');
    if (projAffSelect) {
      projAffSelect.innerHTML = registeredCompanies.length
        ? '<option value="">-- Pilih Afiliasi / Mitra Terdaftar --</option>' +
          registeredCompanies.map(c => {
            const catLabel = (c.relation_category || 'sponsorship').toUpperCase();
            return `<option value="${c.company_name}">[${catLabel}] ${c.company_name}</option>`;
          }).join('')
        : '<option value="">Belum ada entitas terdaftar di Tab 05</option>';
    }

    categories.forEach((cat) => {
      const listEl = document.getElementById(`list-aff-${cat}`);
      if (!listEl) return;

      const items = registeredCompanies.filter(c => (c.relation_category || 'sponsorship') === cat);
      if (!items.length) {
        listEl.innerHTML = `<p class="empty-note">Belum ada ${cat} yang terdaftar.</p>`;
        return;
      }

      listEl.innerHTML = items.map(c => {
        const subMeta = cat === 'beneficiaries'
          ? `Type: ${c.sub_type || '-'}`
          : `${cat === 'fellowship' ? 'Bidang' : 'Sektor'}: ${c.sector || '-'}`;
        const contactMeta = `PIC: ${c.contact_person || '-'} (${c.contact_email || '-'})`;

        return `
          <div class="list-item-card">
            <div>
              <strong>${c.company_name}</strong>
              <small style="display:block;">${subMeta} • ${contactMeta}</small>
            </div>
            <div style="display: flex; gap: 6px; flex-shrink: 0;">
              <button type="button" class="save-row-btn" data-view-aff-id="${c.id}" data-view-aff-name="${c.company_name}">View Profile</button>
              <button type="button" class="danger-mini-btn" data-cut-ties-id="${c.id}" data-cut-ties-name="${c.company_name}">Cut Ties</button>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-view-aff-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          showToast(`Membuka profil "${btn.dataset.viewAffName}" (ID: ${btn.dataset.viewAffId}).`);
        });
      });

      listEl.querySelectorAll('[data-cut-ties-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const name = btn.dataset.cutTiesName;
          if (!window.confirm(`CUT TIES WARNING:\nYakin memutus hubungan dan menghapus "${name}" dari daftar ${cat.toUpperCase()}?`)) {
            return;
          }
          const { error: delErr } = await supabase
            .from('affiliated_companies')
            .delete()
            .eq('id', btn.dataset.cutTiesId);

          if (delErr) showToast(delErr.message, true);
          else {
            showToast(`Cut ties selesai: "${name}" dihapus dari daftar.`);
            await fetchAffiliatedCompanies();
          }
        });
      });
    });
  }

  document.querySelectorAll('.aff-register-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const category = form.dataset.category;
      const fd = new FormData(form);

      const company_name = (fd.get('entity_name') || '').toString().trim();
      const sector = (fd.get('sector_field') || '').toString().trim() || null;
      const sub_type = (fd.get('sub_type') || '').toString().trim() || null;
      const contact_person = (fd.get('contact_person') || '').toString().trim() || null;
      const contact_email = (fd.get('contact_email') || '').toString().trim() || null;

      if (!company_name) return;

      const { error } = await supabase
        .from('affiliated_companies')
        .insert({
          relation_category: category,
          company_name,
          sector,
          sub_type,
          contact_person,
          contact_email
        });

      if (error) {
        showToast(error.message, true);
      } else {
        form.reset();
        showToast(`"${company_name}" berhasil didaftarkan di ${category.toUpperCase()}!`);
        await fetchAffiliatedCompanies();
      }
    });
  });

  await fetchAffiliatedCompanies();

  // A2. SMART MATCHING ENGINE UNTUK ENTITAS, KETUA, & MITRA (SPONSORSHIP / SUPPORTSHIP / FELLOWSHIP)
 const bindTypeSel = document.getElementById('bindTargetType');
 const bindSearchInp = document.getElementById('bindKeywordSearch');
 const bindEntitySuggEl = document.getElementById('bindEntitySuggestions');
 const bindIdInp = document.getElementById('bindRecordId');
 const bindTitleInp = document.getElementById('bindRecordTitle');

 const bindLeaderDisp = document.getElementById('bindLeaderDisplay');

 const bindAffInp = document.getElementById('bindAffiliationName');
 const bindAffIdInp = document.getElementById('bindAffiliateId');
 const bindAffSuggEl = document.getElementById('bindAffiliateSuggestions');
 const bindAffHintEl = document.getElementById('bindAffiliateStatusHint');

 let bindEntitiesCache = [];

 // Fungsi pemeringkat kemiripan string (makin spesifik makin atas)
 function rankMatches(items, query, getPrimaryText, getSecondaryText = () => '') {
   const q = query.toLowerCase().trim();
   if (!q) return [];
   const tokens = q.split(/\s+/).filter(Boolean);

   return items
     .map((item) => {
       const primary = (getPrimaryText(item) || '').toLowerCase();
       const secondary = (getSecondaryText(item) || '').toLowerCase();
       const combined = `${primary} ${secondary}`;
       let score = 0;

       if (primary === q) score += 100;
       else if (primary.startsWith(q)) score += 75;
       else if (primary.includes(q)) score += 50;
       else if (secondary.includes(q)) score += 30;

       // Bonus kecocokan per kata (multi-keyword specificity)
       let matchedTokens = 0;
       tokens.forEach((tk) => {
         if (primary.includes(tk)) { score += 15; matchedTokens++; }
         else if (secondary.includes(tk)) { score += 8; matchedTokens++; }
       });

       if (tokens.length > 1 && matchedTokens === tokens.length) score += 25;
       return { item, score };
     })
     .filter(entry => entry.score > 0)
     .sort((a, b) => b.score - a.score)
     .slice(0, 8)
     .map(entry => entry.item);
 }

 async function fetchBindEntities() {
   if (!bindTypeSel) return;
   const entryType = bindTypeSel.value; // 'project' | 'community' | 'contingent'
   const { data, error } = await supabase
     .from('projects')
     .select('id, title, entry_type, status, leader_id, leader_name, affiliation_name, affiliation_category')
     .eq('entry_type', entryType)
     .order('updated_at', { ascending: false });

   if (error) {
     showToast(`Error load ${entryType}: ${error.message}`, true);
     bindEntitiesCache = [];
     return;
   }
   bindEntitiesCache = data || [];
 }

 function selectBindEntity(item) {
   bindIdInp.value = item.id;
   bindTitleInp.value = item.title || '';
   bindSearchInp.value = item.title || '';
   bindEntitySuggEl.style.display = 'none';

   // Tampilkan Ketua secara read-only
   if (bindLeaderDisp) {
     bindLeaderDisp.value = item.leader_name || 'Belum ditetapkan oleh anggota';
   }

   // Isi otomatis Mitra jika sudah ada & valid
   const existingAffName = item.affiliation_name || '';
   const validMitra = registeredCompanies.find(
     c => ['sponsorship', 'supportship', 'fellowship'].includes(c.relation_category) &&
          c.company_name.toLowerCase() === existingAffName.toLowerCase()
   );
   if (validMitra) {
     bindAffInp.value = validMitra.company_name;
     bindAffIdInp.value = validMitra.id;
     if (bindAffHintEl) {
       bindAffHintEl.style.color = '#86efac';
       bindAffHintEl.textContent = `Terverifikasi: [${validMitra.relation_category.toUpperCase()}] ${validMitra.company_name}`;
     }
   } else {
     bindAffInp.value = existingAffName;
     bindAffIdInp.value = '';
     if (bindAffHintEl) {
       bindAffHintEl.style.color = existingAffName ? '#fca5a5' : '#94a3b8';
       bindAffHintEl.textContent = existingAffName
         ? 'Peringatan: Mitra lama tidak ditemukan di daftar Sponsorship/Supportship/Fellowship.'
         : 'Hanya menerima entitas dari kategori Sponsorship, Supportship, dan Fellowship.';
     }
   }
 }

 if (bindTypeSel) {
   bindTypeSel.addEventListener('change', async () => {
     bindSearchInp.value = '';
     bindIdInp.value = '';
     bindTitleInp.value = '';
     if (bindLeaderDisp) bindLeaderDisp.value = '';
     bindAffInp.value = '';
     bindAffIdInp.value = '';
     bindEntitySuggEl.style.display = 'none';
     await fetchBindEntities();
   });

   // 1. Suggestion Engine untuk Project / Program / Contingent
   bindSearchInp?.addEventListener('input', () => {
     const q = bindSearchInp.value.trim();
     if (!q) {
       bindEntitySuggEl.style.display = 'none';
       return;
     }

     const matches = rankMatches(bindEntitiesCache, q, x => x.title, x => x.status);
     if (!matches.length) {
       bindEntitySuggEl.style.display = 'block';
       bindEntitySuggEl.innerHTML = '<div style="padding:10px 14px; font-size:12px; color:#94a3b8;">Tidak ada judul yang cocok di kategori ini.</div>';
       return;
     }

     bindEntitySuggEl.style.display = 'block';
     bindEntitySuggEl.innerHTML = matches.map((m, idx) => `
       <div data-ent-sugg="${idx}" style="padding:9px 14px; font-size:12.5px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); color:#e2e8f0;">
         <strong>${m.title}</strong>
         <small style="display:block; color:#94a3b8;">Status: ${m.status || '-'} • Ketua: ${m.leader_name || 'Belum ditetapkan'}</small>
       </div>
     `).join('');

     bindEntitySuggEl.querySelectorAll('[data-ent-sugg]').forEach((el) => {
       el.addEventListener('click', () => {
         selectBindEntity(matches[Number(el.dataset.entSugg)]);
       });
     });
   });

   // 2. Suggestion Engine untuk Mitra (HANYA Sponsorship, Supportship, Fellowship — TANPA Beneficiaries)
   function getAllowedAffiliates() {
     return registeredCompanies.filter(c =>
       ['sponsorship', 'supportship', 'fellowship'].includes((c.relation_category || '').toLowerCase())
     );
   }

   bindAffInp?.addEventListener('input', () => {
     bindAffIdInp.value = '';
     const q = bindAffInp.value.trim();

     if (!q) {
       bindAffSuggEl.style.display = 'none';
       if (bindAffHintEl) {
         bindAffHintEl.style.color = '#94a3b8';
         bindAffHintEl.textContent = 'Kosongkan jika ingin melepas mitra, atau ketik nama terdaftar.';
       }
       return;
     }

     const allowedPool = getAllowedAffiliates();
     const exactMatch = allowedPool.find(c => c.company_name.toLowerCase() === q.toLowerCase());
     if (exactMatch) {
       bindAffIdInp.value = exactMatch.id;
       if (bindAffHintEl) {
         bindAffHintEl.style.color = '#86efac';
         bindAffHintEl.textContent = `Cocok: [${exactMatch.relation_category.toUpperCase()}] ${exactMatch.company_name}`;
       }
     } else if (bindAffHintEl) {
       bindAffHintEl.style.color = '#fca5a5';
       bindAffHintEl.textContent = 'Nama belum cocok dengan daftar Sponsorship / Supportship / Fellowship.';
     }

     const matches = rankMatches(allowedPool, q, c => c.company_name, c => `${c.relation_category} ${c.sector || ''}`);
     if (!matches.length) {
       bindAffSuggEl.style.display = 'block';
       bindAffSuggEl.innerHTML = '<div style="padding:10px 14px; font-size:12px; color:#fca5a5;">Tidak ada di Sponsorship, Supportship, maupun Fellowship. Tidak dapat di-update.</div>';
       return;
     }

     bindAffSuggEl.style.display = 'block';
     bindAffSuggEl.innerHTML = matches.map((c, idx) => `
       <div data-aff-sugg="${idx}" style="padding:9px 14px; font-size:12.5px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); color:#e2e8f0;">
         <strong>${c.company_name}</strong> <span style="color:#fcd34d;">[${(c.relation_category || '').toUpperCase()}]</span>
         <small style="display:block; color:#94a3b8;">${c.sector || '-'} • PIC: ${c.contact_person || '-'}</small>
       </div>
     `).join('');

     bindAffSuggEl.querySelectorAll('[data-aff-sugg]').forEach((el) => {
       el.addEventListener('click', () => {
         const picked = matches[Number(el.dataset.affSugg)];
         bindAffInp.value = picked.company_name;
         bindAffIdInp.value = picked.id;
         bindAffSuggEl.style.display = 'none';
         if (bindAffHintEl) {
           bindAffHintEl.style.color = '#86efac';
           bindAffHintEl.textContent = `Terverifikasi: [${picked.relation_category.toUpperCase()}] ${picked.company_name}`;
         }
       });
     });
   });

   // Tutup dropdown suggestion saat klik di luar
   document.addEventListener('click', (e) => {
     if (!bindSearchInp?.contains(e.target) && !bindEntitySuggEl?.contains(e.target)) {
       if (bindEntitySuggEl) bindEntitySuggEl.style.display = 'none';
     }
     if (!bindAffInp?.contains(e.target) && !bindAffSuggEl?.contains(e.target)) {
       if (bindAffSuggEl) bindAffSuggEl.style.display = 'none';
     }
   });

   // Submit Update Bind (Hanya Mitra — Ketua Tidak Diubah Admin)
   document.getElementById('adminBindAffiliationForm')?.addEventListener('submit', async (e) => {
     e.preventDefault();
     const id = bindIdInp.value;
     if (!id) {
       showToast('Pilih terlebih dahulu Project, Program, atau Contingent dari suggestion.', true);
       return;
     }

     const affTyped = bindAffInp.value.trim();
     let matchedAffiliate = null;
     if (affTyped) {
       matchedAffiliate = getAllowedAffiliates().find(
         c => c.id === bindAffIdInp.value || c.company_name.toLowerCase() === affTyped.toLowerCase()
       );
       if (!matchedAffiliate) {
         showToast('Gagal update: Nama perusahaan/komunitas tidak terdaftar di Sponsorship, Supportship, atau Fellowship!', true);
         return;
       }
     }

     const updatePayload = {
       affiliation_name: matchedAffiliate ? matchedAffiliate.company_name : null,
       affiliations: matchedAffiliate ? matchedAffiliate.company_name : null,
       affiliation_category: matchedAffiliate ? matchedAffiliate.relation_category : null,
       updated_at: new Date().toISOString()
     };

     const { error } = await supabase
       .from('projects')
       .update(updatePayload)
       .eq('id', id);

     if (error) {
       showToast(error.message, true);
     } else {
       showToast(
         matchedAffiliate
           ? `Berhasil bind "${bindTitleInp.value}" ke [${matchedAffiliate.relation_category.toUpperCase()}] ${matchedAffiliate.company_name}!`
           : `Mitra afiliasi untuk "${bindTitleInp.value}" telah dilepas.`
       );
       await fetchBindEntities();
       await loadDashboardData();
     }
   });

   await fetchBindEntities();
 }

 // B. MAINTENANCE CASHFLOW (SEARCH -> AUTO-FILL SEMUA KOLOM)
 const cfSearchInp = document.getElementById('maintCfSearch');
 const cfIdInp = document.getElementById('maintCfId');
 const cfDateInp = document.getElementById('maintCfDate');
 const cfFactorInp = document.getElementById('maintCfFactor');
 const cfVaultInp = document.getElementById('maintCfVault');
 const cfInInp = document.getElementById('maintCfIn');
 const cfOutInp = document.getElementById('maintCfOut');
 const cfBankInp = document.getElementById('maintCfBank');
 const cfNotesInp = document.getElementById('maintCfNotes');
 let cfCache = [];

 function recalcMaintBank() {
   const v = parseFloat(cfVaultInp?.value) || 0;
   const i = parseFloat(cfInInp?.value) || 0;
   const o = parseFloat(cfOutInp?.value) || 0;
   if (cfBankInp) cfBankInp.value = (v + i - o).toFixed(2);
 }
 [cfVaultInp, cfInInp, cfOutInp].forEach(el => el?.addEventListener('input', recalcMaintBank));

 function fillCashflowForm(row) {
   if (!row) return;
   cfIdInp.value = row.id;
   cfDateInp.value = row.transaction_date || '';
   cfFactorInp.value = row.input_factor || '';
   cfVaultInp.value = row.vault_before ?? 0;
   cfInInp.value = row.cash_in ?? 0;
   cfOutInp.value = row.cash_out ?? 0;
   cfBankInp.value = row.current_bank ?? 0;
   cfNotesInp.value = row.notes || '';
 }

 async function fetchCashflowMaint() {
   const { data, error } = await supabase.from('financial_cashflow').select('*').order('transaction_date', { ascending: false });
   if (error) {
     showToast(`Cashflow error: ${error.message}`, true);
     return;
   }
   cfCache = data || [];
   if (cfCache.length) fillCashflowForm(cfCache[0]);
 }

 cfSearchInp?.addEventListener('input', () => {
   const q = cfSearchInp.value.toLowerCase().trim();
   if (!q) return;
   const found = cfCache.find(r =>
     (r.input_factor || '').toLowerCase().includes(q) ||
     (r.transaction_date || '').includes(q) ||
     (r.notes || '').toLowerCase().includes(q)
   );
   if (found) fillCashflowForm(found);
 });

 document.getElementById('maintCashflowForm')?.addEventListener('submit', async (e) => {
   e.preventDefault();
   const id = cfIdInp.value;
   if (!id) return;
   const vault_before = parseFloat(cfVaultInp.value) || 0;
   const cash_in = parseFloat(cfInInp.value) || 0;
   const cash_out = parseFloat(cfOutInp.value) || 0;
   const current_bank = vault_before + cash_in - cash_out;

   const { error } = await supabase.from('financial_cashflow').update({
     transaction_date: cfDateInp.value,
     input_factor: cfFactorInp.value.trim() || null,
     vault_before,
     cash_in,
     cash_out,
     current_bank,
     notes: cfNotesInp.value.trim() || null
   }).eq('id', id);

   if (error) showToast(error.message, true);
   else {
     showToast('Baris cashflow berhasil diperbarui!');
     await fetchCashflowMaint();
   }
 });

 document.getElementById('maintCfDeleteBtn')?.addEventListener('click', async () => {
   const id = cfIdInp.value;
   if (!id || !window.confirm('Yakin hapus baris cashflow ini?')) return;
   await supabase.from('financial_cashflow').delete().eq('id', id);
   showToast('Baris cashflow dihapus.');
   cfIdInp.value = '';
   await fetchCashflowMaint();
 });

 await fetchCashflowMaint();

 // C. LPJ / BUDGET REPORT (ONLY UPLOAD & DELETE - NO UPDATE)
    const lpjSearchInp = document.getElementById('maintLpjSearch');
    const lpjListEl = document.getElementById('adminLpjDeleteList');
    const lpjDateDefault = document.getElementById('adminLpjDate');
    if (lpjDateDefault) lpjDateDefault.value = new Date().toISOString().slice(0, 10);
    let lpjCache = [];

    function renderAdminLpjList() {
      if (!lpjListEl) return;
      const q = (lpjSearchInp?.value || '').toLowerCase().trim();
      const filtered = lpjCache.filter(r =>
        (r.title || '').toLowerCase().includes(q) ||
        (r.affiliation_name || '').toLowerCase().includes(q)
      );

      if (!filtered.length) {
        lpjListEl.innerHTML = '<p class="empty-note">Belum ada dokumen LPJ yang cocok.</p>';
        return;
      }

      lpjListEl.innerHTML = filtered.map(r => `
        <div class="list-item-card">
          <div>
            <strong>${r.title}</strong>
            <small>${r.affiliation_name} • ${new Date(r.report_date).toLocaleDateString('id-ID')} • <a href="${r.lpj_pdf_url}" target="_blank" rel="noopener" style="color:#93c5fd; text-decoration:underline;">Buka PDF ↗</a></small>
          </div>
          <button type="button" class="danger-mini-btn" data-del-lpj="${r.id}">Hapus</button>
        </div>
      `).join('');

      lpjListEl.querySelectorAll('[data-del-lpj]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!window.confirm('Yakin hapus dokumen LPJ ini? Kamu bisa upload ulang setelah dihapus.')) return;
          const { error } = await supabase.from('financial_lpj').delete().eq('id', btn.dataset.delLpj);
          if (error) showToast(error.message, true);
          else {
            showToast('Dokumen LPJ dihapus.');
            await fetchLpjMaint();
          }
        });
      });
    }

    async function fetchLpjMaint() {
      const { data, error } = await supabase.from('financial_lpj').select('*').order('report_date', { ascending: false });
      if (error) {
        showToast(`LPJ error: ${error.message}`, true);
        return;
      }
      lpjCache = data || [];
      renderAdminLpjList();
    }

    lpjSearchInp?.addEventListener('input', renderAdminLpjList);

    document.getElementById('adminUploadLpjForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('adminLpjSubmitBtn');
      const fileInp = document.getElementById('adminLpjPdfFile');
      if (!fileInp || !fileInp.files.length) return;

      btn.disabled = true;
      btn.textContent = 'Mengunggah LPJ...';

      const file = fileInp.files[0];
      const path = `financial/lpj/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
      const { error: upErr } = await supabase.storage.from('stoic-papers').upload(path, file);

      if (upErr) {
        showToast(upErr.message, true);
        btn.disabled = false;
        btn.textContent = 'Upload Budget Report (LPJ)';
        return;
      }

      const { data: uData } = supabase.storage.from('stoic-papers').getPublicUrl(path);
      const { data: { session: curSess } } = await supabase.auth.getSession();

      const { error } = await supabase.from('financial_lpj').insert({
        title: document.getElementById('adminLpjTitle').value.trim(),
        affiliation_name: document.getElementById('adminLpjAff').value.trim(),
        report_date: document.getElementById('adminLpjDate').value,
        lpj_pdf_url: uData.publicUrl,
        uploaded_by: curSess?.user?.id || null
      });

      btn.disabled = false;
      btn.textContent = 'Upload Budget Report (LPJ)';

      if (error) {
        showToast(error.message, true);
      } else {
        e.target.reset();
        if (lpjDateDefault) lpjDateDefault.value = new Date().toISOString().slice(0, 10);
        showToast('Budget Report (LPJ) baru berhasil di-upload!');
        await fetchLpjMaint();
      }
    });

    await fetchLpjMaint();
}

  // Panggil langsung di awal agar dropdown #projAffiliations tidak pernah nyangkut "Memuat..."
  try {
    await loadFinancialMaintenance();
  } catch (err) {
    console.error('Financial/Affiliation load error:', err);
  }

  try { await loadDashboardData(); } catch (e) { console.error(e); }
  try { await refreshAdminRegistry(); } catch (e) { console.error(e); }
  try { await loadCommitsInbox(); } catch (e) { console.error(e); }
  try { await loadIncomingMeritCommits(); } catch (e) { console.error(e); }
  try { await loadInvites(); } catch (e) { console.error(e); }
});