document.addEventListener('DOMContentLoaded', () => {
  const spotlight = document.getElementById('spotlight');
  const heroImage = document.getElementById('heroImage');
  const scrollContainer = document.getElementById('scrollContainer');
  const heroVideoEl = document.querySelector('.hero-video');
  const navSectionEl = document.getElementById('directory');

  // =========================================================================
  // 1. EFEK SPOTLIGHT & PARALLAX MOUSE (HERO SECTION)
  // =========================================================================
  document.addEventListener('mousemove', (e) => {
    const x = e.clientX;
    const y = e.clientY;

    if (spotlight) {
      spotlight.style.setProperty('--mouse-x', `${x}px`);
      spotlight.style.setProperty('--mouse-y', `${y}px`);
    }

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;

    const moveX = (x - centerX) * -0.02;
    const moveY = (y - centerY) * -0.01;

    if (heroImage) {
      heroImage.style.transform = `translate3d(${moveX}px, ${moveY}px, 0)`;
    }
  });

  // =========================================================================
  // 2. SCROLL REVEAL & AUTO-PAUSE HERO VIDEO SAAT PINDAH KE NAV PAGE
  // =========================================================================
  const revealItems = document.querySelectorAll('.reveal-item');
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
      } else {
        entry.target.classList.remove('is-visible');
      }
    });
  }, { root: scrollContainer, threshold: 0.2 });

  revealItems.forEach((item) => revealObserver.observe(item));

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target.id === 'directory') {
        if (entry.isIntersecting) {
          if (heroVideoEl && !heroVideoEl.paused) heroVideoEl.pause();
        } else {
          if (heroVideoEl && heroVideoEl.paused) heroVideoEl.play().catch(() => {});
        }
      }
    });
  }, { root: scrollContainer, threshold: 0.5 });

  if (navSectionEl) sectionObserver.observe(navSectionEl);

  // =========================================================================
  // 3. INTERAKSI KARTU (HOVER & KLIK TRANSISI KE HALAMAN BARU)
  // =========================================================================
  const cards = Array.from(document.querySelectorAll('.corp-card'));
  const directoryWrapper = document.getElementById('directoryWrapper');
  const videoPreview = document.getElementById('navVideoPreview');
  const previewVidEl = document.getElementById('navPreviewVid');
  const directoryHeader = document.getElementById('directoryHeader');
  const headerContentBox = document.getElementById('headerContentBox');
  const canvas = document.getElementById('particleCanvas');

  let activeCardEl = null;
  let isTransitioning = false;
  let pauseTimeout = null;
  let liveCardBounds = { left: 0, top: 0, width: 0, height: 0, centerX: 0, centerY: 0 };
  let burstParticles = [];

  cards.forEach((hoveredCard, hoveredIdx) => {
    hoveredCard.addEventListener('mouseenter', () => {
      if (isTransitioning) return;
      activeCardEl = hoveredCard;
      if (pauseTimeout) clearTimeout(pauseTimeout);

      if (directoryWrapper) directoryWrapper.classList.add('has-card-hover');

      if (videoPreview && previewVidEl) {
        const videoSrc = hoveredCard.getAttribute('data-video');
        if (videoSrc && previewVidEl.getAttribute('src') !== videoSrc) {
          previewVidEl.setAttribute('src', videoSrc);
        }

        previewVidEl.play().catch(() => {});
        videoPreview.classList.remove('from-right', 'from-left');

        if (hoveredIdx <= 1) {
          videoPreview.classList.add('from-right');
          if (directoryHeader) {
            directoryHeader.classList.remove('align-right');
            directoryHeader.style.removeProperty('--header-shift');
          }
        } else {
          videoPreview.classList.add('from-left');
          if (directoryHeader && headerContentBox) {
            const shiftDistance = directoryHeader.offsetWidth - headerContentBox.offsetWidth;
            directoryHeader.style.setProperty('--header-shift', `${shiftDistance}px`);
            directoryHeader.classList.add('align-right');
          }
        }

        requestAnimationFrame(() => {
          videoPreview.classList.add('active');
        });
      }

      const cardRect = hoveredCard.getBoundingClientRect();
      let stackLayer = 0;

      cards.forEach((card, idx) => {
        card.classList.remove('is-active', 'is-tucked');

        if (idx === hoveredIdx) {
          card.classList.add('is-active');
        } else {
          stackLayer++;
          const otherRect = card.getBoundingClientRect();

          const peekDirection = hoveredIdx <= 1 ? -1 : 1;
          const deltaX = (cardRect.left - otherRect.left) + (stackLayer * 10 * peekDirection);
          const deltaY = stackLayer * 4;
          const scaleVal = 1 - (stackLayer * 0.045);
          const rotateVal = peekDirection * (stackLayer * 1.4);

          card.classList.add('is-tucked');
          card.style.setProperty('--tuck-x', `${deltaX}px`);
          card.style.setProperty('--tuck-y', `${deltaY}px`);
          card.style.setProperty('--tuck-scale', `${scaleVal}`);
          card.style.setProperty('--tuck-rotate', `${rotateVal}deg`);
        }
      });
    });

    hoveredCard.addEventListener('mouseleave', () => {
      if (isTransitioning) return;
      activeCardEl = null;

      if (directoryWrapper) directoryWrapper.classList.remove('has-card-hover');

      if (videoPreview) {
        videoPreview.classList.remove('active');
      }
      if (previewVidEl) {
        pauseTimeout = setTimeout(() => {
          if (!activeCardEl && !isTransitioning) previewVidEl.pause();
        }, 600);
      }

      if (directoryHeader) {
        directoryHeader.classList.remove('align-right');
        directoryHeader.style.removeProperty('--header-shift');
      }

      cards.forEach((card) => {
        card.classList.remove('is-active', 'is-tucked');
        card.style.removeProperty('--tuck-x');
        card.style.removeProperty('--tuck-y');
        card.style.removeProperty('--tuck-scale');
        card.style.removeProperty('--tuck-rotate');
      });
    });

    hoveredCard.addEventListener('click', (e) => {
      e.preventDefault();
      if (isTransitioning) return;
      isTransitioning = true;

      const targetUrl = hoveredCard.getAttribute('href');
      const flowDirection = hoveredIdx <= 1 ? 1 : -1;

      sessionStorage.setItem('stoic_particle_exit_dir', flowDirection === 1 ? 'right' : 'left');
      spawnCardEnergyBurst(hoveredCard, flowDirection);

      cards.forEach((c, idx) => {
        if (idx === hoveredIdx) {
          c.classList.add('is-shattering');
        } else {
          c.classList.add('is-hidden-fast');
        }
      });

      if (videoPreview) videoPreview.classList.remove('active');

      setTimeout(() => {
        if (targetUrl && targetUrl !== '#') {
          window.location.href = targetUrl;
        }
      }, 1050);
    });
  });

  function spawnCardEnergyBurst(cardEl, direction) {
    if (!canvas) return;
    const cardRect = cardEl.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();

    const startX = cardRect.left - canvasRect.left;
    const startY = cardRect.top - canvasRect.top;
    const w = cardRect.width;
    const h = cardRect.height;

    const cols = 26;
    const rows = 30;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = startX + (c / cols) * w + (Math.random() * 6 - 3);
        const py = startY + (r / rows) * h + (Math.random() * 6 - 3);

        const progressFactor = direction === 1 ? (c / cols) : (1 - c / cols);
        const delayFrames = Math.floor((1 - progressFactor) * 14 + Math.random() * 6);

        burstParticles.push({
          x: px,
          y: py,
          originY: py,
          vx: direction * (4.5 + Math.random() * 6.5),
          vy: (Math.random() - 0.5) * 2.5,
          swirlFreq: 0.04 + Math.random() * 0.04,
          swirlAmp: 18 + Math.random() * 35,
          phase: Math.random() * Math.PI * 2,
          size: Math.random() * 2.2 + 1.2,
          alpha: 0.85 + Math.random() * 0.15,
          delay: delayFrames,
          age: 0
        });
      }
    }
  }

  // =========================================================================
  // 4. CANVAS PARTIKEL (FLOW + KUNANG-KUNANG + BURST SHATTER SWIRL)
  // =========================================================================
  if (canvas && navSectionEl) {
    const ctx = canvas.getContext('2d');
    let width, height;
    let particles = [];

    const mouse = { x: -9999, y: -9999, active: false };

    navSectionEl.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active = true;
    });

    navSectionEl.addEventListener('mouseleave', () => {
      mouse.active = false;
    });

    const STREAM_COUNT = 22;
    const PARTICLES_PER_STREAM = 65;

    class FlowParticle {
      constructor(streamIndex, progress) {
        this.streamIndex = streamIndex;
        this.lane = (streamIndex / (STREAM_COUNT - 1)) * 2 - 1;
        this.progress = progress;
        this.speed = 0.0008 + Math.random() * 0.0005;
        this.size = Math.random() * 1.4 + 0.8;
        this.baseAlpha = Math.random() * 0.45 + 0.25;
        this.alpha = this.baseAlpha;

        this.x = 0;
        this.y = 0;
        this.offsetX = 0;
        this.offsetY = 0;

        this.isSurvivorFirefly = Math.random() < 0.13;
        this.perimeterPos = Math.random();
        this.perimeterSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.0005 + Math.random() * 0.001);
        this.edgeSpread = 2 + Math.random() * 16;
        this.wobblePhase = Math.random() * Math.PI * 2;
        this.blinkPhase = Math.random() * Math.PI * 2;
        this.blinkSpeed = 0.02 + Math.random() * 0.03;
      }

      getCardEdgePoint(time) {
        const { left, top, width: boxW, height: boxH } = liveCardBounds;
        const perimeter = 2 * (boxW + boxH);
        const dist = this.perimeterPos * perimeter;

        let px = left;
        let py = top;
        let nx = 0;
        let ny = 0;

        if (dist < boxW) {
          px = left + dist;
          py = top;
          ny = -1;
        } else if (dist < boxW + boxH) {
          px = left + boxW;
          py = top + (dist - boxW);
          nx = 1;
        } else if (dist < 2 * boxW + boxH) {
          px = left + boxW - (dist - (boxW + boxH));
          py = top + boxH;
          ny = 1;
        } else {
          px = left;
          py = top + boxH - (dist - (2 * boxW + boxH));
          nx = -1;
        }

        const floatWobble = Math.sin(time * 0.002 + this.wobblePhase) * 4;
        const spread = this.edgeSpread + floatWobble;

        return {
          x: px + nx * spread + Math.cos(time * 0.0015 + this.wobblePhase) * 3,
          y: py + ny * spread + Math.sin(time * 0.0015 + this.wobblePhase) * 3
        };
      }

      update(time) {
        if (isTransitioning) {
          this.alpha += (0 - this.alpha) * 0.12;
          return;
        }

        if (activeCardEl) {
          if (this.isSurvivorFirefly) {
            this.perimeterPos = (this.perimeterPos + this.perimeterSpeed + 1) % 1;
            const target = this.getCardEdgePoint(time);

            this.x += (target.x - this.x) * 0.09;
            this.y += (target.y - this.y) * 0.09;

            this.blinkPhase += this.blinkSpeed;
            this.alpha = 0.15 + ((Math.sin(this.blinkPhase) + 1) / 2) * 0.75;
          } else {
            this.x += (liveCardBounds.centerX - this.x) * 0.1;
            this.y += (liveCardBounds.centerY - this.y) * 0.1;
            this.alpha += (0 - this.alpha) * 0.12;
          }
        } else {
          this.progress += this.speed;
          if (this.progress > 1) this.progress -= 1;

          const baseX = this.progress * width;
          const pinchCenter = 0.52;
          const distFromPinch = (this.progress - pinchCenter) * Math.PI * 1.45;
          const waveEnvelope = Math.sin(distFromPinch) * (height * 0.28);
          const verticalDrift = Math.sin(this.progress * 4 + time * 0.001) * 18;
          const targetY = (height * 0.52) + (this.lane * waveEnvelope) + verticalDrift;

          if (mouse.active) {
            const currentX = baseX + this.offsetX;
            const currentY = targetY + this.offsetY;

            const dx = mouse.x - currentX;
            const dy = mouse.y - currentY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const suctionRadius = 240;

            if (distance < suctionRadius) {
              const force = Math.pow((suctionRadius - distance) / suctionRadius, 1.6);
              const pullX = dx * force * 0.14 - dy * force * 0.03;
              const pullY = dy * force * 0.14 + dx * force * 0.03;

              this.offsetX += pullX;
              this.offsetY += pullY;
            }
          }

          this.offsetX *= 0.91;
          this.offsetY *= 0.91;

          const goalX = baseX + this.offsetX;
          const goalY = targetY + this.offsetY;

          this.x += (goalX - this.x) * 0.08;
          this.y += (goalY - this.y) * 0.08;
          this.alpha += (this.baseAlpha - this.alpha) * 0.08;
        }
      }

      draw() {
        if (this.alpha < 0.02) return;

        const currentSize = this.size * 1.8;
        ctx.fillStyle = activeCardEl
          ? `rgba(255, 240, 195, ${this.alpha})`
          : `rgba(175, 205, 245, ${this.alpha})`;

        ctx.fillRect(this.x, this.y, currentSize, currentSize);
      }
    }

    function initParticles() {
      width = canvas.width = navSectionEl.offsetWidth;
      height = canvas.height = navSectionEl.offsetHeight;
      particles = [];

      for (let s = 0; s < STREAM_COUNT; s++) {
        for (let p = 0; p < PARTICLES_PER_STREAM; p++) {
          const progress = (p / PARTICLES_PER_STREAM) + (Math.random() * 0.015);
          const pt = new FlowParticle(s, progress % 1);
          pt.x = pt.progress * width;
          pt.y = height * 0.5;
          particles.push(pt);
        }
      }
    }

    function animateParticles(time) {
      ctx.clearRect(0, 0, width, height);

      if (activeCardEl && !isTransitioning) {
        const cardRect = activeCardEl.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        liveCardBounds = {
          left: cardRect.left - canvasRect.left,
          top: cardRect.top - canvasRect.top,
          width: cardRect.width,
          height: cardRect.height,
          centerX: (cardRect.left - canvasRect.left) + cardRect.width / 2,
          centerY: (cardRect.top - canvasRect.top) + cardRect.height / 2
        };
      }

      for (let i = 0; i < particles.length; i++) {
        particles[i].update(time);
        particles[i].draw();
      }

      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const bp = burstParticles[i];
        bp.age++;

        if (bp.age > bp.delay) {
          bp.vx *= 1.045;
          bp.x += bp.vx;
          bp.y += bp.vy + Math.sin(bp.age * bp.swirlFreq + bp.phase) * (bp.swirlAmp * 0.08);
          bp.alpha -= 0.014;
        }

        if (bp.alpha <= 0) {
          burstParticles.splice(i, 1);
          continue;
        }

        ctx.fillStyle = bp.age % 2 === 0
          ? `rgba(190, 220, 255, ${bp.alpha})`
          : `rgba(255, 235, 185, ${bp.alpha})`;
        ctx.fillRect(bp.x, bp.y, bp.size, bp.size);
      }

      requestAnimationFrame(animateParticles);
    }

    initParticles();
    requestAnimationFrame(animateParticles);

    window.addEventListener('resize', initParticles);
  }

  // =========================================================================
  // 5. SISTEM AKUN CLOUD (SUPABASE AUTH + PROFILES TABLE)
  // =========================================================================
  const SUPABASE_URL = 'https://pkhvqhfjxthhrfdldrqq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_GeUb7P-jm3HSKijAl36ZeA_rPb_c9mZ';

  const supabaseClient = (window.supabase && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes('TEMPEL_ANON'))
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  const navAuthBtn = document.getElementById('navAuthBtn');
  const authOverlay = document.getElementById('stoicAuthOverlay');
  const authCloseBtn = document.getElementById('authCloseBtn');
  const authTabs = document.querySelectorAll('.auth-tab');
  const signInForm = document.getElementById('signInForm');
  const signUpForm = document.getElementById('signUpForm');
  const authFeedback = document.getElementById('authFeedback');
  const authFormsView = document.getElementById('authFormsView');
  const authProfileView = document.getElementById('authProfileView');
  const signOutBtn = document.getElementById('signOutBtn');

  const showFeedback = (msg, type = 'error') => {
    if (!authFeedback) return;
    authFeedback.textContent = msg;
    authFeedback.className = `auth-feedback is-${type}`;
  };

  const clearFeedback = () => {
    if (!authFeedback) return;
    authFeedback.textContent = '';
    authFeedback.className = 'auth-feedback';
  };

  const openAuthModal = () => {
    clearFeedback();
    if (authOverlay) authOverlay.classList.add('is-open');
  };

  const closeAuthModal = () => {
    if (authOverlay) authOverlay.classList.remove('is-open');
  };

  if (navAuthBtn) {
    navAuthBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openAuthModal();
    });
  }

  if (authCloseBtn) authCloseBtn.addEventListener('click', closeAuthModal);
  if (authOverlay) {
    authOverlay.addEventListener('click', (e) => {
      if (e.target === authOverlay) closeAuthModal();
    });
  }

  authTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      clearFeedback();
      authTabs.forEach((t) => t.classList.remove('is-active'));
      tab.classList.add('is-active');

      const target = tab.dataset.tab;
      if (target === 'signin') {
        signInForm.style.display = 'flex';
        signUpForm.style.display = 'none';
        document.getElementById('authModalTitle').textContent = 'Institutional Sign In';
      } else {
        signInForm.style.display = 'none';
        signUpForm.style.display = 'flex';
        document.getElementById('authModalTitle').textContent = 'Join STOIC Consortium';
      }
    });
  });

  const CLASS_CONFIG = {
    guest:         { label: 'Guest',         needCode: false, codeName: '',              needDoc: false, docName: '' },
    member:        { label: 'Member',        needCode: true,  codeName: 'Member Code',   needDoc: true,  docName: 'Invitation / LoA Letter (PDF)' },
    teacher:       { label: 'Teacher',       needCode: true,  codeName: 'Mentor Code',   needDoc: false, docName: '' },
    affiliation:   { label: 'Affiliation',   needCode: true,  codeName: 'Access Code',   needDoc: true,  docName: 'Special Access Card (PDF)' },
    administrator: { label: 'Administrator', needCode: true,  codeName: 'Mandate Key',   needDoc: true,  docName: 'Assignment Letter (PDF)' },
    council:       { label: 'Council',       needCode: true,  codeName: 'Masterkey',     needDoc: false, docName: '' }
  };

  let currentAuthUser = null;
  let currentProfileCache = null;

  async function syncUserUI(user) {
    currentAuthUser = user;
    const navDashboardBtn = document.getElementById('navDashboardBtn');
    const navPicBtn = document.getElementById('navPicBtn');
    const navAdminBtn = document.getElementById('navAdminBtn');

    if (!user) {
      if (navAuthBtn) {
        navAuthBtn.style.display = 'inline-flex';
        navAuthBtn.textContent = 'Sign in';
        navAuthBtn.classList.remove('is-logged-in');
      }
      if (navDashboardBtn) navDashboardBtn.style.display = 'none';
      if (navPicBtn) navPicBtn.style.display = 'none';
      if (navAdminBtn) navAdminBtn.style.display = 'none';
      if (authFormsView) authFormsView.style.display = 'block';
      if (authProfileView) authProfileView.style.display = 'none';
      return;
    }

    let profileData = {
      full_name: user.user_metadata?.full_name || user.email.split('@')[0],
      institution: user.user_metadata?.institution || 'Affiliated Member',
      classification: 'guest',
      requested_classification: null,
      verification_status: 'none',
      merit_points: 0,
      stoic_id_code: 'GUEST-PENDING',
      role: 'member'
    };

    if (supabaseClient) {
      const { data } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
      if (data) profileData = { ...profileData, ...data };
    }
    currentProfileCache = profileData;

    const navFinBtn = document.getElementById('navFinBtn');
    const isSuspended = profileData.account_status === 'suspended';
    const isGuest = (profileData.classification || 'guest') === 'guest' && profileData.role !== 'admin';
    const isCouncil = !isSuspended && (profileData.classification === 'council' || profileData.role === 'admin');
    const isAdminPic = !isSuspended && profileData.classification === 'administrator';
    const isAffiliation = !isSuspended && profileData.classification === 'affiliation';

    // Dashboard hanya tampil untuk non-guest dan non-admin/council
    if (navDashboardBtn) {
      navDashboardBtn.style.display = (!isSuspended && !isGuest && !isCouncil && user) ? 'inline-flex' : 'none';
    }
    if (navPicBtn) navPicBtn.style.display = isAdminPic ? 'inline-flex' : 'none';
    if (navAdminBtn) navAdminBtn.style.display = isCouncil ? 'inline-flex' : 'none';

    const firstName = profileData.full_name.split(' ')[0];
    if (navAuthBtn) {
      navAuthBtn.style.display = 'inline-flex';
      navAuthBtn.textContent = isSuspended ? `⊘ ${firstName} (Suspended)` : `● ${firstName}`;
      navAuthBtn.classList.add('is-logged-in');
    }

    const classLabel = (CLASS_CONFIG[profileData.classification]?.label || profileData.classification).toUpperCase();
    const badgeEl = document.getElementById('idCardClassificationBadge');
    if (isSuspended) {
      badgeEl.textContent = 'ACCOUNT SUSPENDED • FEATURES DISABLED';
      badgeEl.style.color = '#fca5a5';
    } else {
      badgeEl.textContent = `VERIFIED • ${classLabel}`;
      badgeEl.style.color = '';
    }

    document.getElementById('profileIdNumber').textContent = profileData.stoic_id_code || 'GUEST-ID';
    document.getElementById('profileDisplayName').textContent = profileData.full_name;
    document.getElementById('profileDisplayEmail').textContent = user.email;
    document.getElementById('profileDisplayInst').textContent =
      profileData.classification === 'administrator' && profileData.pic_region
        ? `Region ${profileData.pic_region} — ${profileData.institution}`
        : profileData.institution;
    document.getElementById('profileDisplayTrack').textContent = classLabel;
    document.getElementById('profileMeritPoints').textContent = `${profileData.merit_points || 0} PTS`;

    const pendingBox = document.getElementById('pendingRedeemBox');
    const pendingTitle = document.getElementById('pendingRedeemTitle');
    if (pendingBox && pendingTitle) {
      if (!isSuspended && profileData.verification_status === 'pending' && profileData.requested_classification) {
        const reqCfg = CLASS_CONFIG[profileData.requested_classification] || { label: profileData.requested_classification, codeName: 'Verification Code' };
        pendingTitle.textContent = `Menunggu Aktivasi: ${reqCfg.label} (${reqCfg.codeName})`;
        pendingBox.style.display = 'block';
      } else {
        pendingBox.style.display = 'none';
      }
    }

    if (authFormsView) authFormsView.style.display = 'none';
    if (authProfileView) authProfileView.style.display = 'block';
  }

  // Tampilkan Region, Company Name, & upload PDF sesuai klasifikasi yang dipilih
  const regTrackSelect = document.getElementById('regTrack');
  const picRegionField = document.getElementById('picRegionField');
  const regPicRegion = document.getElementById('regPicRegion');
  const affCompanyField = document.getElementById('affCompanyField');
  const regAffCompany = document.getElementById('regAffCompany');
  const regInstLabel = document.querySelector('label[for="regInstitution"]');
  const docField = document.getElementById('verificationDocField');
  const docLabel = document.getElementById('verificationDocLabel');
  const docInput = document.getElementById('regVerificationDoc');

  async function loadAffiliatedCompaniesDropdown() {
    if (!supabaseClient || !regAffCompany) return;
    const { data } = await supabaseClient
      .from('affiliated_companies')
      .select('company_name')
      .order('company_name', { ascending: true });

    regAffCompany.innerHTML = '<option value="">-- Pilih Perusahaan Terdaftar --</option>' +
      (data || []).map(c => `<option value="${c.company_name}">${c.company_name}</option>`).join('');
  }
  loadAffiliatedCompaniesDropdown();

  if (regTrackSelect) {
    regTrackSelect.addEventListener('change', () => {
      const isAdminPic = regTrackSelect.value === 'administrator';
      const isAff = regTrackSelect.value === 'affiliation';
      const cfg = CLASS_CONFIG[regTrackSelect.value] || CLASS_CONFIG.guest;

      if (picRegionField) picRegionField.style.display = isAdminPic ? 'flex' : 'none';
      if (affCompanyField) {
        affCompanyField.style.display = isAff ? 'flex' : 'none';
        if (regAffCompany) regAffCompany.required = isAff;
      }

      if (regInstLabel) {
        regInstLabel.textContent = isAdminPic
          ? 'Asal Sekolah yang di-PIC-kan *'
          : (isAff ? 'Divisi / Cabang Perusahaan' : 'School / Affiliated Institution');
      }

      if (docField && docInput && docLabel) {
        docField.style.display = cfg.needDoc ? 'flex' : 'none';
        docLabel.textContent = `Upload ${cfg.docName} *`;
        docInput.required = cfg.needDoc;
        if (!cfg.needDoc) docInput.value = '';
      }
    });
  }
  if (signInForm) {
  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;

    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    clearFeedback();

    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    btn.disabled = false;
    btn.textContent = 'Sign In to Consortium';

    if (error) {
      showFeedback(error.message, 'error');
      return;
    }

    if (data.user) {
      await syncUserUI(data.user);
      showFeedback('Signed in successfully.', 'success');
    }
  });
}

  // Tahap 1: Register & Kirim Dokumen (Tanpa butuh kode di awal)
  if (signUpForm) {
    signUpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!supabaseClient) return;

      const btn = document.getElementById('regSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Submitting Application...';
      clearFeedback();

      const fullName = document.getElementById('regName').value.trim();
      const institution = document.getElementById('regInstitution').value.trim();
      const requestedClass = document.getElementById('regTrack').value;
      const cfg = CLASS_CONFIG[requestedClass] || CLASS_CONFIG.guest;
      const docFile = docInput && docInput.files ? docInput.files[0] : null;
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;

      if (cfg.needDoc && !docFile) {
        showFeedback(`Wajib mengunggah ${cfg.docName} agar Admin dapat menerbitkan ${cfg.codeName}.`, 'error');
        btn.disabled = false;
        btn.textContent = 'Register & Issue ID Card';
        return;
      }

      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, institution, classification: 'guest' }
        }
      });

      if (error) {
        showFeedback(error.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Register & Issue ID Card';
        return;
      }

      if (data.user) {
        let uploadedDocUrl = null;
        if (docFile) {
          const cleanName = docFile.name.replace(/\s+/g, '_');
          const storagePath = `credentials/${requestedClass}/${data.user.id}_${Date.now()}_${cleanName}`;
          const { error: upErr } = await supabaseClient.storage.from('stoic-papers').upload(storagePath, docFile);
          if (!upErr) {
            const { data: pubData } = supabaseClient.storage.from('stoic-papers').getPublicUrl(storagePath);
            uploadedDocUrl = pubData.publicUrl;
          }
        }

        const selectedAffCompany = (requestedClass === 'affiliation' && regAffCompany) ? regAffCompany.value : null;
        if (requestedClass === 'affiliation' && !selectedAffCompany) {
          showFeedback('Silakan pilih Company Name yang terdaftar.', 'error');
          btn.disabled = false;
          btn.textContent = 'Register & Issue ID Card';
          return;
        }

        const isDirectGuest = requestedClass === 'guest';
        await supabaseClient.from('profiles').upsert({
          id: data.user.id,
          full_name: fullName,
          email,
          institution: selectedAffCompany || institution,
          affiliation_name: selectedAffCompany,
          classification: 'guest',
          requested_classification: isDirectGuest ? null : requestedClass,
          verification_status: isDirectGuest ? 'verified' : 'pending',
          pic_region: requestedClass === 'administrator' && regPicRegion ? regPicRegion.value : null,
          verification_doc_url: uploadedDocUrl,
          stoic_id_code: isDirectGuest ? `GUE-${Math.floor(100000 + Math.random() * 900000)}` : 'PENDING-KEY',
          role: 'member'
        });
      }

      btn.disabled = false;
      btn.textContent = 'Register & Issue ID Card';

      if (data.session) {
        await syncUserUI(data.user);
        showFeedback(
          requestedClass === 'guest'
            ? 'Akun Guest aktif!'
            : `Pengajuan ${cfg.label} terkirim! Tunggu ${cfg.codeName} dari Admin lalu masukkan di kartu profil Anda.`,
          'success'
        );
      } else {
        showFeedback('Akun dibuat! Cek email untuk konfirmasi lalu Sign In.', 'success');
      }
    });
  }

  // Tahap 2: Tukar Kode Verifikasi setelah dikirim oleh Admin
  const redeemCodeForm = document.getElementById('redeemCodeForm');
  if (redeemCodeForm) {
    redeemCodeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!supabaseClient || !currentAuthUser || !currentProfileCache) return;

      const codeVal = document.getElementById('redeemCodeInput').value.trim();
      const fbEl = document.getElementById('redeemFeedback');
      const btn = document.getElementById('redeemCodeBtn');
      btn.disabled = true;
      btn.textContent = '...';

      const { data: ok, error } = await supabaseClient.rpc('claim_verification_code', {
        p_user_id: currentAuthUser.id,
        p_email: currentAuthUser.email,
        p_classification: currentProfileCache.requested_classification,
        p_code: codeVal,
        p_doc_url: currentProfileCache.verification_doc_url || null
      });

      btn.disabled = false;
      btn.textContent = 'Activate';

      if (error || !ok) {
        fbEl.style.color = '#fca5a5';
        fbEl.textContent = 'Kode tidak valid, sudah terpakai, atau tidak cocok dengan email Anda.';
        return;
      }

      fbEl.style.color = '#86efac';
      fbEl.textContent = 'Verifikasi berhasil! Klasifikasi Anda telah diaktifkan.';
      document.getElementById('redeemCodeInput').value = '';
      await syncUserUI(currentAuthUser);
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      if (!supabaseClient) return;
      await supabaseClient.auth.signOut();
      await syncUserUI(null);
      closeAuthModal();
    });
  }

  if (supabaseClient) {
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
      syncUserUI(session?.user || null);
    });
  }
  // =========================================================================
  // 6. FORGOT PASSWORD & RECOVERY FLOW (SUPABASE AUTH)
  // =========================================================================
  const forgotPasswordTrigger = document.getElementById('forgotPasswordTrigger');
  const forgotPasswordForm = document.getElementById('forgotPasswordForm');
  const updateNewPasswordForm = document.getElementById('updateNewPasswordForm');
  const backToSignInBtn = document.getElementById('backToSignInBtn');

  function showOnlyAuthForm(formToShow, modalTitleText) {
    [signInForm, signUpForm, forgotPasswordForm, updateNewPasswordForm].forEach(f => {
      if (f) f.style.display = 'none';
    });
    if (formToShow) formToShow.style.display = 'flex';
    const titleEl = document.getElementById('authModalTitle');
    if (titleEl && modalTitleText) titleEl.textContent = modalTitleText;
  }

  if (forgotPasswordTrigger) {
    forgotPasswordTrigger.addEventListener('click', () => {
      clearFeedback();
      const typedLoginEmail = document.getElementById('loginEmail')?.value.trim();
      const resetEmailInp = document.getElementById('resetEmailInput');
      if (typedLoginEmail && resetEmailInp) resetEmailInp.value = typedLoginEmail;
      showOnlyAuthForm(forgotPasswordForm, 'Recover Account Password');
    });
  }

  if (backToSignInBtn) {
    backToSignInBtn.addEventListener('click', () => {
      clearFeedback();
      showOnlyAuthForm(signInForm, 'Institutional Sign In');
    });
  }

  if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!supabaseClient) return;

      const btn = document.getElementById('sendResetLinkBtn');
      const email = document.getElementById('resetEmailInput').value.trim();
      if (!email) return;

      btn.disabled = true;
      btn.textContent = 'Sending link...';
      clearFeedback();

      const redirectUrl = `${window.location.origin}${window.location.pathname}`;
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl
      });

      btn.disabled = false;
      btn.textContent = 'Send Recovery Link';

      if (error) {
        showFeedback(error.message, 'error');
      } else {
        showFeedback('Tautan reset password telah dikirim! Silakan cek Inbox atau folder Spam email Anda.', 'success');
      }
    });
  }

  if (supabaseClient) {
    supabaseClient.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        openAuthModal();
        if (authFormsView) authFormsView.style.display = 'block';
        if (authProfileView) authProfileView.style.display = 'none';
        showOnlyAuthForm(updateNewPasswordForm, 'Set New Password');
        clearFeedback();
      }
    });
  }

  if (updateNewPasswordForm) {
    updateNewPasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!supabaseClient) return;

      const btn = document.getElementById('saveNewPasswordBtn');
      const newPassword = document.getElementById('newRecoveredPassword').value;

      btn.disabled = true;
      btn.textContent = 'Updating...';
      clearFeedback();

      const { data, error } = await supabaseClient.auth.updateUser({
        password: newPassword
      });

      btn.disabled = false;
      btn.textContent = 'Update Password & Sign In';

      if (error) {
        showFeedback(error.message, 'error');
      } else {
        e.target.reset();
        if (data?.user) await syncUserUI(data.user);
        showFeedback('Kata sandi berhasil diperbarui!', 'success');
      }
    });
  }
});