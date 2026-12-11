(function () {
  const SUPABASE_URL = 'https://pkhvqhfjxthhrfdldrqq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_GeUb7P-jm3HSKijAl36ZeA_rPb_c9mZ';

  let profilesIndex = null;
  let profilesById = null;
  let profilesByStoicId = null;
  let sortedProfileNames = [];
  let activePopoverEl = null;

  async function loadProfilesIndex() {
    if (profilesIndex && profilesIndex.size > 0) return profilesIndex;
    if (!window.supabase) return new Map();

    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data, error } = await sb
      .from('profiles')
      .select('id, stoic_id, full_name, avatar_url, institution, company_name, classification');

    if (error || !data) return new Map();

    const mapName = new Map();
    const mapId = new Map();
    const mapStoic = new Map();

    data.forEach((p) => {
      if (p.id) mapId.set(String(p.id), p);
      if (p.stoic_id) mapStoic.set(String(p.stoic_id).toLowerCase(), p);
      if (p.full_name && p.full_name.trim().length >= 3) {
        mapName.set(p.full_name.trim().toLowerCase(), p);
      }
    });

    sortedProfileNames = Array.from(mapName.keys()).sort((a, b) => b.length - a.length);
    profilesIndex = mapName;
    profilesById = mapId;
    profilesByStoicId = mapStoic;
    return mapName;
  }

  function injectLinkerStyles() {
    if (document.getElementById('stoic-profile-linker-style')) return;
    const style = document.createElement('style');
    style.id = 'stoic-profile-linker-style';
    style.textContent = `
      .stoic-profile-link {
        color: inherit;
        text-decoration: none;
        border-bottom: 1px dashed rgba(147, 197, 253, 0.6);
        cursor: pointer !important;
        transition: color 0.18s ease, border-color 0.18s ease;
      }
      .stoic-profile-link:hover {
        color: #93c5fd !important;
        border-bottom-color: #93c5fd;
      }
      #stoicMiniProfilePopover {
        position: fixed;
        z-index: 999999 !important;
        width: 300px;
        background: #0b0e14;
        border: 1px solid rgba(147, 197, 253, 0.35);
        border-radius: 14px;
        padding: 14px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.92), 0 0 0 1px rgba(255, 255, 255, 0.06);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #f8fafc;
        opacity: 0;
        transform: translateY(6px) scale(0.98);
        transition: opacity 0.16s ease, transform 0.16s ease;
        pointer-events: auto;
      }
      #stoicMiniProfilePopover.is-visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .smp-header { display: flex; align-items: center; gap: 12px; }
      .smp-avatar {
        width: 46px; height: 46px; border-radius: 999px;
        object-fit: cover; background: #1e293b;
        border: 1.5px solid rgba(147, 197, 253, 0.45); flex-shrink: 0;
      }
      .smp-info { min-width: 0; flex: 1; }
      .smp-name {
        font-size: 14.5px; font-weight: 700; color: #ffffff;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .smp-sub {
        font-size: 11.5px; color: #94a3b8; margin-top: 2px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        font-family: 'JetBrains Mono', monospace;
      }
      .smp-footer {
        margin-top: 12px; padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
      }
      .smp-role-tag {
        font-size: 10px; font-family: 'JetBrains Mono', monospace;
        text-transform: uppercase; padding: 3px 8px; border-radius: 6px;
        background: rgba(147, 197, 253, 0.12); color: #93c5fd;
        border: 1px solid rgba(147, 197, 253, 0.25);
      }
      .smp-action-btn {
        font-size: 11.5px; font-weight: 600; color: #07090e;
        background: #93c5fd; border: none; border-radius: 8px;
        padding: 6px 12px; text-decoration: none; cursor: pointer;
        display: inline-flex; align-items: center; gap: 4px;
      }
      .smp-action-btn:hover { background: #bfdbfe; }
    `;
    document.head.appendChild(style);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function buildProfileUrl(prof, fallbackName = '', fallbackUid = '') {
    if (prof?.stoic_id) return `profile.html?id=${encodeURIComponent(prof.stoic_id)}`;
    if (prof?.id) return `profile.html?uid=${encodeURIComponent(prof.id)}`;
    if (fallbackUid) return `profile.html?uid=${encodeURIComponent(fallbackUid)}`;
    return `profile.html?name=${encodeURIComponent(fallbackName)}`;
  }

  function closeMiniProfilePopover() {
    if (activePopoverEl) {
      activePopoverEl.remove();
      activePopoverEl = null;
    }
  }

  function showMiniProfilePopover(triggerEl, prof, fallbackName = '', fallbackUid = '') {
    closeMiniProfilePopover();

    const displayName = prof?.full_name || fallbackName || 'Investigator';
    const stoicCode = prof?.stoic_id || 'STOIC-MEMBER';
    const orgName = prof?.company_name || prof?.institution || 'Consortium Member';
    const avatarSrc = prof?.avatar_url || 'assets/media/stoic_main_logo.png';
    const roleLabel = (prof?.classification || 'member').toUpperCase();
    const targetUrl = buildProfileUrl(prof, displayName, fallbackUid);

    const pop = document.createElement('div');
    pop.id = 'stoicMiniProfilePopover';
    pop.innerHTML = `
      <div class="smp-header">
        <img class="smp-avatar" src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(displayName)}" onerror="this.src='assets/media/stoic_main_logo.png'">
        <div class="smp-info">
          <div class="smp-name">${escapeHtml(displayName)}</div>
          <div class="smp-sub">${escapeHtml(stoicCode)} • ${escapeHtml(orgName)}</div>
        </div>
      </div>
      <div class="smp-footer">
        <span class="smp-role-tag">${escapeHtml(roleLabel)}</span>
        <a href="${targetUrl}" class="smp-action-btn">See This Profile →</a>
      </div>
    `;

    document.body.appendChild(pop);
    activePopoverEl = pop;

    const rect = triggerEl.getBoundingClientRect();
    const popWidth = 300;
    const popHeight = pop.offsetHeight || 115;

    let left = rect.left;
    if (left + popWidth > window.innerWidth - 14) left = window.innerWidth - popWidth - 14;
    if (left < 14) left = 14;

    let top = rect.bottom + 8;
    if (top + popHeight > window.innerHeight - 14) top = Math.max(14, rect.top - popHeight - 8);

    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    requestAnimationFrame(() => pop.classList.add('is-visible'));
  }

  document.addEventListener('click', (e) => {
    if (!activePopoverEl) return;
    if (!activePopoverEl.contains(e.target) && !e.target.closest('.stoic-profile-link')) {
      closeMiniProfilePopover();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMiniProfilePopover();
  });

  function isInsideExcludedArea(node) {
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el) return true;
    return Boolean(
      el.closest('form, input, textarea, select, option, button, script, style, #stoicMiniProfilePopover')
    );
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  async function linkifyProfileNames(root = document.body) {
    injectLinkerStyles();
    const map = await loadProfilesIndex();

    // 1. Elemen eksplisit dengan atribut data-profile-* (langsung aktif walau DB belum termuat)
    root.querySelectorAll('[data-profile-name], [data-profile-uid], [data-profile-id]').forEach((el) => {
      if (el.dataset.profileLinked || isInsideExcludedArea(el)) return;
      el.dataset.profileLinked = '1';
      el.classList.add('stoic-profile-link');

      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        let matched = null;
        const uid = el.dataset.profileUid || '';
        const sid = el.dataset.profileId || '';
        const fallback = el.dataset.profileName || el.textContent.trim();

        if (sid && profilesByStoicId) matched = profilesByStoicId.get(sid.toLowerCase());
        if (!matched && uid && profilesById) matched = profilesById.get(uid);
        if (!matched && fallback && map) matched = map.get(fallback.trim().toLowerCase());

        showMiniProfilePopover(el, matched, fallback, uid);
      });
    });

    // 2. Scan Text Node otomatis untuk halaman lain (contingents, projects, programs, dll.)
    if (!map || !map.size || !sortedProfileNames.length) return;

    const pattern = new RegExp(`\\b(${sortedProfileNames.map(escapeRegex).join('|')})\\b`, 'gi');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(textNode) {
        if (!textNode.nodeValue || textNode.nodeValue.trim().length < 3) return NodeFilter.FILTER_REJECT;
        const parent = textNode.parentElement;
        if (!parent || parent.closest('.stoic-profile-link') || isInsideExcludedArea(parent)) {
          return NodeFilter.FILTER_REJECT;
        }
        return pattern.test(textNode.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });

    const nodesToProcess = [];
    let current;
    while ((current = walker.nextNode())) nodesToProcess.push(current);

    nodesToProcess.forEach((textNode) => {
      const text = textNode.nodeValue;
      pattern.lastIndex = 0;
      let match;
      let lastIdx = 0;
      const frag = document.createDocumentFragment();
      let hasReplacement = false;

      while ((match = pattern.exec(text)) !== null) {
        const matchedText = match[0];
        const prof = map.get(matchedText.toLowerCase());
        if (!prof) continue;

        hasReplacement = true;
        if (match.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));

        const span = document.createElement('span');
        span.className = 'stoic-profile-link';
        span.dataset.profileLinked = '1';
        span.textContent = matchedText;
        span.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          showMiniProfilePopover(span, prof, matchedText, prof.id);
        });

        frag.appendChild(span);
        lastIdx = match.index + matchedText.length;
      }

      if (hasReplacement) {
        if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        textNode.parentNode.replaceChild(frag, textNode);
      }
    });
  }

  function initProfileLinker() {
    linkifyProfileNames();
    setTimeout(() => linkifyProfileNames(), 900);
    setTimeout(() => linkifyProfileNames(), 2200);

    let debounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      if (!mutations.some(m => m.addedNodes && m.addedNodes.length > 0)) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => linkifyProfileNames(), 150);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProfileLinker);
  } else {
    initProfileLinker();
  }
})();