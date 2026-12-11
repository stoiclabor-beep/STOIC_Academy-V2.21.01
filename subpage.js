document.addEventListener('DOMContentLoaded', () => {
  const spotlight = document.getElementById('spotlight');
  const canvas = document.getElementById('formationCanvas');
  const titleEl = document.getElementById('targetPageTitle');
  const lineRows = Array.from(document.querySelectorAll('.text-line-row'));

  // Efek Spotlight mengikuti mouse
  document.addEventListener('mousemove', (e) => {
    if (spotlight) {
      spotlight.style.setProperty('--mouse-x', `${e.clientX}px`);
      spotlight.style.setProperty('--mouse-y', `${e.clientY}px`);
    }
  });

  if (!canvas || !titleEl) return;
  const ctx = canvas.getContext('2d');
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  // 1. Cek arah masuk partikel berdasarkan arah keluar dari Nav Page sebelumnya
  // Jika di Nav Page partikel pergi ke 'left', maka di page baru muncul dari 'right' (dan sebaliknya)
  const navExitDir = sessionStorage.getItem('stoic_particle_exit_dir') || 'right';
  const entryFromRight = navExitDir === 'left';

  // 2. Sampling piksel teks judul untuk target 20% partikel pembentuk judul
  function getTitlePixelTargets() {
    const rect = titleEl.getBoundingClientRect();
    const computedStyle = window.getComputedStyle(titleEl);

    const offscreen = document.createElement('canvas');
    offscreen.width = Math.ceil(rect.width) + 20;
    offscreen.height = Math.ceil(rect.height) + 20;
    const octx = offscreen.getContext('2d');

    octx.fillStyle = '#ffffff';
    octx.font = `${computedStyle.fontWeight} ${computedStyle.fontSize} ${computedStyle.fontFamily}`;
    octx.textBaseline = 'top';
    octx.fillText(titleEl.textContent.trim(), 0, 4);

    const imgData = octx.getImageData(0, 0, offscreen.width, offscreen.height).data;
    const targets = [];
    const step = 3; // Kerapatan bintik pembentuk huruf

    for (let y = 0; y < offscreen.height; y += step) {
      for (let x = 0; x < offscreen.width; x += step) {
        const alpha = imgData[(y * offscreen.width + x) * 4 + 3];
        if (alpha > 128) {
          targets.push({
            x: rect.left + x,
            y: rect.top + y
          });
        }
      }
    }
    return targets;
  }

  // 3. Ukur koordinat & lebar masing-masing dari 5 baris teks (ujung kanan tidak rata)
  function getFiveLineMetrics() {
    return lineRows.map((row) => {
      const span = row.querySelector('.line-reveal-text');
      const rect = span.getBoundingClientRect();
      return {
        rowEl: row,
        spanEl: span,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        centerY: rect.top + rect.height * 0.55,
        progress: 0 // 0.0 -> 1.0 (persentase teks yang sudah terbentuk)
      };
    });
  }

  // Tunggu font siap sebelum mengukur posisi teks & piksel judul
  document.fonts.ready.then(() => {
    const titleTargets = getTitlePixelTargets();
    const linesData = getFiveLineMetrics();

    // Total partikel: 1.500 (20% = 300 untuk Judul, 80% = 1.200 dibagi 5 -> 240 per baris)
    const TOTAL_PARTICLES = 1500;
    const TITLE_COUNT = Math.floor(TOTAL_PARTICLES * 0.20); // 20%
    const PER_LINE_COUNT = Math.floor((TOTAL_PARTICLES - TITLE_COUNT) / 5); // 16% per baris

    const particles = [];

    // --- Buat 20% Partikel Pembentuk Judul ---
    for (let i = 0; i < TITLE_COUNT; i++) {
      const target = titleTargets.length > 0
        ? titleTargets[Math.floor((i / TITLE_COUNT) * titleTargets.length)]
        : { x: 100, y: 150 };

      const startX = entryFromRight
        ? width + 60 + Math.random() * 350
        : -60 - Math.random() * 350;
      const startY = height * 0.45 + (Math.random() - 0.5) * 320;

      particles.push({
        group: 'title',
        x: startX,
        y: startY,
        tx: target.x,
        ty: target.y,
        ease: 0.032 + Math.random() * 0.025,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlAmp: 35 + Math.random() * 55,
        size: Math.random() * 1.6 + 1.1,
        alpha: 0.9
      });
    }

    // --- Buat 80% Partikel Pembentuk 5 Baris (Dibagi 5 Rata) ---
    for (let lineIdx = 0; lineIdx < 5; lineIdx++) {
      const lineInfo = linesData[lineIdx];

      for (let p = 0; p < PER_LINE_COUNT; p++) {
        const startX = entryFromRight
          ? width + 80 + Math.random() * 500
          : -80 - Math.random() * 500;
        const startY = lineInfo.centerY + (Math.random() - 0.5) * 260;

        particles.push({
          group: 'line',
          lineIdx: lineIdx,
          x: startX,
          y: startY,
          // Posisi relatif di dalam "kepala aliran" (stream head) yang sedang menulis baris
          streamOffset: (p / PER_LINE_COUNT) * 65,
          wavePhase: (p / PER_LINE_COUNT) * Math.PI * 6 + Math.random(),
          waveAmp: 4 + Math.random() * 11,
          speedFactor: 0.075 + Math.random() * 0.045,
          size: Math.random() * 1.5 + 1.0,
          alpha: 0.85
        });
      }
    }

    let frame = 0;
    let titleSolidTriggered = false;

    // Kecepatan penulisan masing-masing baris (sedikit berurutan dari baris 1 ke 5)
    const lineSpeeds = [0.0085, 0.0080, 0.0076, 0.0072, 0.0068];

    function animate() {
      ctx.clearRect(0, 0, width, height);
      frame++;

      // Update progres penulisan ke-5 baris dari kiri ke kanan
      let allLinesFinished = true;
      for (let l = 0; l < 5; l++) {
        const line = linesData[l];
        // Beri jeda masuk berjenjang tipis tiap baris (0, 6, 12, 18, 24 frame)
        if (frame > l * 6 && line.progress < 1) {
          line.progress = Math.min(1, line.progress + lineSpeeds[l]);
          // Update mask CSS agar teks muncul tepat di belakang aliran partikel
          line.spanEl.style.setProperty('--reveal-pct', `${(line.progress * 105).toFixed(2)}%`);
        }
        if (line.progress < 1) {
          allLinesFinished = false;
        }
      }

      // Munculkan teks judul asli secara solid setelah partikel bintik-bintik berkumpul (~frame 85)
      if (frame > 85 && !titleSolidTriggered) {
        titleSolidTriggered = true;
        titleEl.classList.add('solid-visible');
      }

      // Render & update semua partikel
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];

        if (pt.group === 'title') {
          // Partikel menuju koordinat bintik judul dengan gerak melengkung
          const dx = pt.tx - pt.x;
          const dy = pt.ty - pt.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          // Ayunan gelombang saat masih jauh, lalu mengunci presisi saat mendekati huruf
          const waveFactor = Math.min(1, dist / 180);
          pt.x += dx * pt.ease;
          pt.y += dy * pt.ease + Math.sin(frame * 0.06 + pt.swirlPhase) * (pt.swirlAmp * 0.04 * waveFactor);

          // Setelah judul solid muncul, partikel bintik perlahan menyatu & memudar
          if (titleSolidTriggered) {
            pt.alpha = Math.max(0, pt.alpha - 0.018);
          }
        } else {
          // Partikel 5 baris: selalu mengejar ujung kepala penulisan (leading edge) baris tersebut
          const line = linesData[pt.lineIdx];
          const leadingEdgeX = line.left + line.progress * line.width;

          // Target X mengikuti kepala penulisan yang bergerak ke kanan
          const targetX = leadingEdgeX + (line.progress < 1 ? pt.streamOffset * 0.4 : 0);
          const targetY = line.centerY + Math.sin(frame * 0.09 + pt.wavePhase) * pt.waveAmp;

          pt.x += (targetX - pt.x) * pt.speedFactor;
          pt.y += (targetY - pt.y) * pt.speedFactor;

          // Aliran partikel tetap menyala selama baris belum selesai (progress < 1)
          // Baru memudar setelah menyentuh ujung kanan baris tersebut
          if (line.progress >= 1) {
            pt.alpha = Math.max(0, pt.alpha - 0.025);
          }
        }

        if (pt.alpha > 0.01) {
          ctx.fillStyle = pt.group === 'title'
            ? `rgba(255, 240, 200, ${pt.alpha})`
            : `rgba(180, 212, 255, ${pt.alpha})`;
          ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
        }
      }

      // Hentikan loop canvas jika judul & seluruh 5 baris sudah selesai terbentuk sempurna
      if (!allLinesFinished || !titleSolidTriggered || particles.some((p) => p.alpha > 0.02)) {
        requestAnimationFrame(animate);
      }
    }

    requestAnimationFrame(animate);
  });
});