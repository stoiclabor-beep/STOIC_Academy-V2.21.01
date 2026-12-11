(() => {
  'use strict';

  const boot = () => {
    const sceneCanvas = document.getElementById('categorySceneCanvas');
    const particleCanvas = document.getElementById('particleFieldCanvas');
    const spotlight = document.getElementById('spotlight');
    const categoryStrip = document.getElementById('categoryStrip');
    const catPills = [...document.querySelectorAll('.cat-pill')];
    const repoRows = [...document.querySelectorAll('.repo-row')];
    const backButton = document.getElementById('backToResearch');

    if (!sceneCanvas || !particleCanvas) return;

    const sceneCtx = sceneCanvas.getContext('2d', { alpha: true });
    const particleCtx = particleCanvas.getContext('2d', { alpha: true });
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const DPR = () => Math.min(window.devicePixelRatio || 1, 2);

    const DEFAULT_THEME = { r: 175, g: 205, b: 245 };
    const THEMES = {
      'waste-treatment':       { r: 45,  g: 212, b: 191 },
      'special-needs':         { r: 251, g: 191, b: 36  },
      'functional-food':       { r: 132, g: 204, b: 22  },
      'entrepreneurship':      { r: 245, g: 158, b: 11  },
      'energy':                { r: 56,  g: 189, b: 248 },
      'iot':                   { r: 96,  g: 165, b: 250 },
      'physics-engineering':   { r: 165, g: 180, b: 252 },
      'applied-social':        { r: 251, g: 113, b: 133 },
      'applied-environmental': { r: 52,  g: 211, b: 153 },
      'applied-life':          { r: 192, g: 132, b: 252 }
    };

    let sceneW = 1, sceneH = 1, fieldW = 1, fieldH = 1;
    let currentColor = { ...DEFAULT_THEME };
    let targetColor = { ...DEFAULT_THEME };
    let activeSceneKey = null;
    let previousSceneKey = null;
    let sceneMix = 1;
    let activeFilter = null;
    let hideSceneTimeout = null;
    let lastTime = 0;
    let frame = 0;

    const mouse = { x: -9999, y: -9999, active: false, px: -9999, py: -9999 };
    const sceneDust = Array.from({ length: 90 }, (_, i) => ({
      x: (i * 0.61803398875) % 1,
      y: (i * 0.38196601125) % 1,
      size: 0.45 + ((i * 17) % 11) / 10,
      phase: i * 1.73,
      speed: 0.08 + ((i * 13) % 9) / 40
    }));

    function resizeCanvas(canvas, ctx, fullWindow) {
      const rect = fullWindow
        ? { width: window.innerWidth, height: window.innerHeight }
        : canvas.getBoundingClientRect();
      const dpr = DPR();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { width: rect.width, height: rect.height };
    }

    function resizeAll() {
      ({ width: sceneW, height: sceneH } = resizeCanvas(sceneCanvas, sceneCtx, false));
      ({ width: fieldW, height: fieldH } = resizeCanvas(particleCanvas, particleCtx, true));
    }
    resizeAll();
    window.addEventListener('resize', resizeAll, { passive: true });

    if (categoryStrip) {
      categoryStrip.addEventListener('wheel', (event) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.preventDefault();
          categoryStrip.scrollLeft += event.deltaY;
        }
      }, { passive: false });
    }

    function setScene(catKey) {
      if (catKey === activeSceneKey) return;
      previousSceneKey = activeSceneKey;
      activeSceneKey = catKey && THEMES[catKey] ? catKey : null;
      sceneMix = 0;
      targetColor = activeSceneKey ? { ...THEMES[activeSceneKey] } : { ...DEFAULT_THEME };
      sceneCanvas.classList.toggle('is-visible', Boolean(activeSceneKey));
    }

    catPills.forEach((pill) => {
      pill.addEventListener('mouseenter', () => {
        if (hideSceneTimeout) clearTimeout(hideSceneTimeout);
        setScene(pill.dataset.cat);
      });
      pill.addEventListener('mouseleave', () => {
        hideSceneTimeout = setTimeout(() => setScene(activeFilter), 150);
      });
      pill.addEventListener('focus', () => setScene(pill.dataset.cat));
      pill.addEventListener('blur', () => setScene(activeFilter));
      pill.addEventListener('click', () => {
        const key = pill.dataset.cat;
        if (activeFilter === key) {
          activeFilter = null;
          catPills.forEach((item) => item.classList.remove('is-active'));
          repoRows.forEach((row) => row.classList.remove('is-hidden'));
          setScene(null);
        } else {
          activeFilter = key;
          catPills.forEach((item) => item.classList.toggle('is-active', item === pill));
          repoRows.forEach((row, index) => {
            const visible = row.dataset.category === key;
            row.classList.toggle('is-hidden', !visible);
            if (visible) {
              row.classList.remove('row-pop');
              void row.offsetWidth;
              row.style.setProperty('--row-delay', `${Math.min(index * 45, 270)}ms`);
              row.classList.add('row-pop');
            }
          });
          setScene(key);
        }
      });
    });

    // Scroll / pointer response is deliberately subtle: the scene reacts, but never fights the content.
    document.addEventListener('mousemove', (event) => {
      mouse.px = mouse.x;
      mouse.py = mouse.y;
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.active = true;
      if (spotlight) {
        spotlight.style.setProperty('--mouse-x', `${event.clientX}px`);
        spotlight.style.setProperty('--mouse-y', `${event.clientY}px`);
      }
    }, { passive: true });
    document.addEventListener('mouseleave', () => { mouse.active = false; });

    const ripples = [];
    window.addEventListener('pointerdown', (event) => {
      ripples.push({ x: event.clientX, y: event.clientY, age: 0, life: 48 });
      if (ripples.length > 8) ripples.shift();
    }, { passive: true });

    if (backButton) {
      backButton.addEventListener('click', () => {
        try { sessionStorage.setItem('stoic_particle_exit_dir', 'right'); } catch (_) {}
      });
    }

    // ----- Small drawing primitives -----
    const rgba = (rgb, alpha = 1) => `rgba(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)},${alpha})`;
    const mix = (a, b, amount) => a + (b - a) * amount;

    function stroke(ctx, color, width = 1, dash = []) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
    }

    function line(ctx, x1, y1, x2, y2, color, width = 1, dash = []) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      stroke(ctx, color, width, dash); ctx.stroke(); ctx.setLineDash([]);
    }

    function dot(ctx, x, y, radius, color, glow = 0) {
      ctx.save();
      if (glow) { ctx.shadowBlur = glow; ctx.shadowColor = color; }
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill(); ctx.restore();
    }

    function roundedRect(ctx, x, y, w, h, r, fill, border, width = 1) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (border) { stroke(ctx, border, width); ctx.stroke(); }
    }

    function polygon(ctx, points, fill, border, width = 1) {
      ctx.beginPath();
      points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (border) { stroke(ctx, border, width); ctx.stroke(); }
    }

    function drawGear(ctx, x, y, radius, teeth, angle, rgb, alpha = 0.32) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.beginPath();
      for (let i = 0; i < teeth * 4; i++) {
        const ring = i % 4 < 2 ? radius : radius * 0.83;
        const a = (i / (teeth * 4)) * Math.PI * 2;
        const px = Math.cos(a) * ring, py = Math.sin(a) * ring;
        if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.045); ctx.fill();
      stroke(ctx, rgba(rgb, alpha), 1.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, radius * 0.25, 0, Math.PI * 2);
      stroke(ctx, rgba(rgb, alpha * 0.9)); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, radius * 0.10, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, alpha); ctx.fill();
      ctx.restore();
    }

    function drawLeaf(ctx, x, y, length, angle, rgb, sway = 0) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle + sway);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(length * 0.68, -length * 0.62, length, 0);
      ctx.quadraticCurveTo(length * 0.64, length * 0.48, 0, 0);
      ctx.fillStyle = rgba(rgb, 0.10); ctx.fill();
      stroke(ctx, rgba(rgb, 0.44), 1); ctx.stroke();
      line(ctx, 0, 0, length * 0.88, 0, rgba(rgb, 0.34), 0.8);
      ctx.restore();
    }

    function drawAtmosphere(ctx, w, h, rgb, t) {
      const cx = w * 0.69, cy = h * 0.43;
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.63);
      glow.addColorStop(0, rgba(rgb, 0.17));
      glow.addColorStop(0.42, rgba(rgb, 0.045));
      glow.addColorStop(1, 'rgba(5,5,5,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

      // Fine technical grid with a slow vertical drift.
      ctx.save(); ctx.globalAlpha = 0.20;
      const grid = Math.max(38, Math.round(w / 13));
      for (let x = (t * 0.006) % grid; x < w; x += grid) {
        line(ctx, x, h * 0.10, x, h * 0.88, rgba(rgb, 0.11), 0.55);
      }
      for (let y = h * 0.12; y < h * 0.90; y += grid) {
        line(ctx, w * 0.18, y, w * 0.98, y, rgba(rgb, 0.10), 0.55);
      }
      ctx.restore();

      // Three drifting depth planes. They keep the illustration grounded without becoming a landscape-only motif.
      const bands = [
        { base: 0.68, amp: 19, phase: 0.2, alpha: 0.035, rate: 0.13 },
        { base: 0.76, amp: 25, phase: 2.1, alpha: 0.052, rate: 0.20 },
        { base: 0.85, amp: 16, phase: 4.3, alpha: 0.075, rate: 0.29 }
      ];
      bands.forEach((band, index) => {
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) {
          const y = h * band.base + Math.sin(x * 0.008 + band.phase + t * 0.00022 * band.rate) * band.amp
            + Math.cos(x * 0.014 - band.phase) * band.amp * 0.28;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h); ctx.closePath();
        ctx.fillStyle = rgba(rgb, band.alpha); ctx.fill();
        ctx.beginPath();
        for (let x = 0; x <= w; x += 14) {
          const y = h * band.base + Math.sin(x * 0.008 + band.phase + t * 0.00022 * band.rate) * band.amp;
          if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        stroke(ctx, rgba(rgb, band.alpha * 2.3), 0.8); ctx.stroke();
      });

      sceneDust.forEach((p) => {
        const x = ((p.x * w + t * p.speed * 0.018) % (w + 20)) - 10;
        const y = p.y * h + Math.sin(t * 0.00045 + p.phase) * 7;
        const a = 0.12 + (Math.sin(t * 0.001 + p.phase) + 1) * 0.11;
        dot(ctx, x, y, p.size, rgba(rgb, a));
      });

      // Calibration marks in the periphery.
      ctx.save(); stroke(ctx, rgba(rgb, 0.23), 0.8);
      const markX = w * 0.88, markY = h * 0.17;
      line(ctx, markX - 12, markY, markX + 12, markY, rgba(rgb, 0.28), 0.8);
      line(ctx, markX, markY - 12, markX, markY + 12, rgba(rgb, 0.28), 0.8);
      ctx.beginPath(); ctx.arc(markX, markY, 18 + Math.sin(t * 0.001) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // ----- Category-specific scenes -----
    function sceneWaste(ctx, w, h, rgb, t) {
      const baseY = h * 0.68, centers = [w * 0.48, w * 0.67, w * 0.86];
      centers.forEach((x, i) => {
        const tankW = 48 + (i % 2) * 8, tankH = 120 + (i % 2) * 28;
        const y = baseY - tankH;
        roundedRect(ctx, x - tankW / 2, y, tankW, tankH, 9, rgba(rgb, 0.035), rgba(rgb, 0.55), 1.25);
        line(ctx, x - tankW * 0.34, y + 17, x + tankW * 0.34, y + 17, rgba(rgb, 0.25), 1);
        // Moving water level and the filter bed.
        ctx.save(); ctx.beginPath(); ctx.rect(x - tankW / 2 + 3, y + 21, tankW - 6, tankH - 26); ctx.clip();
        const waterY = y + tankH * (0.43 + Math.sin(t * 0.0011 + i) * 0.035);
        ctx.beginPath(); ctx.moveTo(x - tankW, waterY);
        for (let k = 0; k <= 12; k++) ctx.lineTo(x - tankW + k * tankW / 6, waterY + Math.sin(k * 0.9 + t * 0.002 + i) * 2.4);
        ctx.lineTo(x + tankW, y + tankH); ctx.lineTo(x - tankW, y + tankH); ctx.closePath();
        ctx.fillStyle = rgba(rgb, 0.13); ctx.fill();
        for (let k = 0; k < 4; k++) {
          roundedRect(ctx, x - tankW / 2 + 5, y + tankH - 22 - k * 8, tankW - 10, 4, 2, rgba(rgb, 0.12 + k * 0.025), null);
        }
        for (let b = 0; b < 5; b++) {
          const phase = (t * 0.00034 + b * 0.21 + i * 0.13) % 1;
          const bx = x + Math.sin(b * 8 + t * 0.001) * tankW * 0.25;
          const by = y + tankH * 0.72 - phase * tankH * 0.48;
          ctx.beginPath(); ctx.arc(bx, by, 1.4 + (b % 2), 0, Math.PI * 2);
          stroke(ctx, rgba(rgb, 0.46), 0.8); ctx.stroke();
        }
        ctx.restore();
        dot(ctx, x, y - 3, 3, rgba(rgb, 0.65), 8);
      });
      // Interconnected pipes, animated flow packets, and a small pump wheel.
      const pipeY = h * 0.39;
      line(ctx, centers[0], pipeY, centers[2], pipeY, rgba(rgb, 0.42), 2);
      centers.forEach((x, i) => {
        line(ctx, x, pipeY, x, baseY - 120 - (i % 2) * 28, rgba(rgb, 0.42), 2);
        dot(ctx, x, pipeY, 3, rgba(rgb, 0.75), 8);
      });
      for (let i = 0; i < 7; i++) {
        const p = (t * 0.00020 + i / 7) % 1;
        dot(ctx, mix(centers[0], centers[2], p), pipeY, 2.3, rgba(rgb, 0.92), 10);
      }
      const px = w * 0.36, py = h * 0.55;
      ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); stroke(ctx, rgba(rgb, 0.4), 1); ctx.stroke();
      ctx.save(); ctx.translate(px, py); ctx.rotate(t * 0.00065);
      for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); line(ctx, 0, 0, 0, 19, rgba(rgb, 0.5), 2); }
      ctx.restore(); dot(ctx, px, py, 4, rgba(rgb, 0.7), 8);
      // Ripples under the installation.
      for (let i = 0; i < 4; i++) {
        const r = ((t * 0.025 + i * 47) % 180) + 15;
        ctx.beginPath(); ctx.ellipse(w * 0.68, h * 0.76, r, r * 0.22, 0, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, (1 - r / 200) * 0.38), 1); ctx.stroke();
      }
    }

    function sceneSpecial(ctx, w, h, rgb, t) {
      const cx = w * 0.69, cy = h * 0.46;
      // Sound / sensory waves pulse independently.
      for (let i = 0; i < 5; i++) {
        const phase = (t * 0.00017 + i / 5) % 1;
        const radius = 22 + phase * 145;
        ctx.beginPath(); ctx.arc(cx, cy, radius, -0.8, Math.PI * 1.7);
        stroke(ctx, rgba(rgb, (1 - phase) * 0.36), 1.1); ctx.stroke();
      }
      // Floating tactile tiles with different shapes and gentle individual motion.
      const tiles = [
        [-118, -48, 30, 30], [102, -96, 24, 24], [-82, 98, 25, 25], [126, 78, 34, 34], [5, -145, 19, 19]
      ];
      tiles.forEach(([ox, oy, size], i) => {
        const x = cx + ox + Math.sin(t * 0.0007 + i) * 8;
        const y = cy + oy + Math.cos(t * 0.0008 + i * 1.7) * 9;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.0005 + i) * 0.12);
        roundedRect(ctx, -size / 2, -size / 2, size, size, 7, rgba(rgb, 0.08), rgba(rgb, 0.56), 1.15);
        if (i % 2 === 0) {
          for (let k = -1; k <= 1; k++) dot(ctx, k * 7, 0, 1.7, rgba(rgb, 0.74));
        } else {
          ctx.beginPath(); ctx.arc(0, 0, size * 0.23, 0, Math.PI * 2); stroke(ctx, rgba(rgb, 0.65), 1); ctx.stroke();
        }
        ctx.restore();
      });
      // Central tactile sound-wave glyph.
      for (let i = 0; i < 7; i++) {
        const x = cx - 48 + i * 16;
        const amplitude = 9 + Math.abs(Math.sin(t * 0.002 + i * 0.65)) * 26;
        line(ctx, x, cy - amplitude, x, cy + amplitude, rgba(rgb, 0.34 + (i % 3) * 0.12), 2.2);
        dot(ctx, x, cy - amplitude, 2, rgba(rgb, 0.75));
      }
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); stroke(ctx, rgba(rgb, 0.78), 1.2); ctx.stroke();
      dot(ctx, cx, cy, 3, rgba(rgb, 0.95), 10);
    }

    function sceneFood(ctx, w, h, rgb, t) {
      const cx = w * 0.70, cy = h * 0.45;
      const nodes = [
        [0, 0], [-92, -55], [90, -70], [-122, 44], [112, 60], [-12, -125], [8, 126], [170, -9], [-175, -5]
      ];
      const rotation = Math.sin(t * 0.00022) * 0.10;
      const transformed = nodes.map(([x, y]) => [cx + x * Math.cos(rotation) - y * Math.sin(rotation), cy + x * Math.sin(rotation) + y * Math.cos(rotation)]);
      const bonds = [[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[2,7],[1,8],[1,3],[2,4],[5,2],[6,4]];
      bonds.forEach(([a,b], i) => {
        line(ctx, transformed[a][0], transformed[a][1], transformed[b][0], transformed[b][1], rgba(rgb, 0.26 + (i % 3) * 0.06), 1.1);
        const p = (t * 0.00018 + i / bonds.length) % 1;
        dot(ctx, mix(transformed[a][0], transformed[b][0], p), mix(transformed[a][1], transformed[b][1], p), 2.1, rgba(rgb, 0.9), 7);
      });
      transformed.forEach(([x, y], i) => {
        const pulse = 3 + Math.sin(t * 0.002 + i) * 1.2;
        ctx.beginPath(); ctx.arc(x, y, pulse + (i === 0 ? 5 : 0), 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, i === 0 ? 0.78 : 0.42), 1); ctx.stroke();
        dot(ctx, x, y, i === 0 ? 4.5 : 2.7, rgba(rgb, 0.78), i === 0 ? 12 : 5);
      });
      // Botanical silhouettes move at a slower rhythm than the molecular network.
      drawLeaf(ctx, cx - 145, cy + 110, 66, -0.4, rgb, Math.sin(t * 0.0008) * 0.10);
      drawLeaf(ctx, cx - 110, cy + 128, 48, 0.65, rgb, Math.sin(t * 0.0008 + 2) * 0.12);
      drawLeaf(ctx, cx + 130, cy - 110, 57, 2.1, rgb, Math.sin(t * 0.0008 + 3) * 0.10);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.399 + t * 0.00008;
        const r = 180 + Math.sin(t * 0.0005 + i) * 8;
        dot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62, 1.1, rgba(rgb, 0.38));
      }
    }

    function sceneEntrepreneurship(ctx, w, h, rgb, t) {
      const base = h * 0.75, start = w * 0.38;
      const heights = [42, 68, 91, 122, 151, 187];
      heights.forEach((height, i) => {
        const x = start + i * 38;
        const hNow = height * (0.96 + Math.sin(t * 0.001 + i * 0.45) * 0.025);
        roundedRect(ctx, x, base - hNow, 25, hNow, 3, rgba(rgb, 0.045 + i * 0.008), rgba(rgb, i === heights.length - 1 ? 0.78 : 0.34), 1.1);
        line(ctx, x + 5, base - hNow + 11, x + 20, base - hNow + 11, rgba(rgb, 0.28), 1);
        if (i === heights.length - 1) dot(ctx, x + 12, base - hNow - 5, 3, rgba(rgb, 0.85), 10);
      });
      // Growth trajectory with a traveling marker and short after-image.
      const points = [[start - 18, base - 18], [start + 55, base - 69], [start + 115, base - 89], [start + 171, base - 150], [start + 238, base - 190]];
      ctx.beginPath(); ctx.moveTo(...points[0]);
      ctx.bezierCurveTo(start + 70, base - 20, start + 80, base - 130, points[2][0], points[2][1]);
      ctx.quadraticCurveTo(start + 194, base - 170, points[4][0], points[4][1]);
      stroke(ctx, rgba(rgb, 0.68), 1.6); ctx.stroke();
      const progress = (t * 0.00013) % 1;
      const px = mix(points[0][0], points[4][0], progress);
      const py = mix(points[0][1], points[4][1], progress) - Math.sin(progress * Math.PI) * 32;
      ctx.beginPath(); ctx.arc(px, py, 10 + Math.sin(t * 0.003) * 2, 0, Math.PI * 2);
      stroke(ctx, rgba(rgb, 0.28), 1); ctx.stroke(); dot(ctx, px, py, 3.4, rgba(rgb, 0.98), 12);
      // Small horizon / moving grid ticks.
      for (let i = 0; i < 18; i++) {
        const x = start - 18 + i * 17;
        line(ctx, x, base + 8, x, base + 8 + (i % 3 === 0 ? 8 : 4), rgba(rgb, 0.30), 0.8);
      }
      line(ctx, start - 30, base + 1, start + 280, base + 1, rgba(rgb, 0.32), 1);
    }

    function sceneEnergy(ctx, w, h, rgb, t) {
      const tx = w * 0.68, ty = h * 0.35, ground = h * 0.76;
      // Sun / power halo with uneven, mechanical rays.
      const pulse = Math.sin(t * 0.0012) * 4;
      ctx.beginPath(); ctx.arc(w * 0.84, h * 0.24, 37 + pulse, 0, Math.PI * 2);
      stroke(ctx, rgba(rgb, 0.30), 1); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * 0.84, h * 0.24, 52 + pulse, 0, Math.PI * 2);
      stroke(ctx, rgba(rgb, 0.16), 0.8, [3, 8]); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8 + t * 0.000025;
        line(ctx, w * 0.84 + Math.cos(a) * 61, h * 0.24 + Math.sin(a) * 61,
          w * 0.84 + Math.cos(a) * (69 + (i % 2) * 5), h * 0.24 + Math.sin(a) * (69 + (i % 2) * 5), rgba(rgb, 0.30), 1);
      }
      // Turbine mast and rotating three-blade rotor.
      polygon(ctx, [[tx - 7, ground], [tx - 2, ty], [tx + 2, ty], [tx + 7, ground]], rgba(rgb, 0.055), rgba(rgb, 0.48), 1.2);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(t * 0.00065);
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI * 2 / 3);
        ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(8, -40, 4, -120);
        ctx.quadraticCurveTo(-7, -74, -3, -5); ctx.closePath();
        ctx.fillStyle = rgba(rgb, 0.10); ctx.fill(); stroke(ctx, rgba(rgb, 0.72), 1.2); ctx.stroke();
        line(ctx, 0, -13, 1, -93, rgba(rgb, 0.30), 0.8);
      }
      ctx.restore(); dot(ctx, tx, ty, 5, rgba(rgb, 0.9), 12);
      // Solar array: perspective panel with a traveling scan reflection.
      const sx = w * 0.40, sy = ground - 52;
      polygon(ctx, [[sx, sy], [sx + 112, sy - 12], [sx + 136, sy + 26], [sx + 20, sy + 40]], rgba(rgb, 0.055), rgba(rgb, 0.44), 1);
      for (let i = 1; i < 5; i++) {
        const x = sx + i * 22;
        line(ctx, x, sy - i * 2.4, x + 20, sy + 32 - i * 2.4, rgba(rgb, 0.29), 0.8);
      }
      for (let i = 1; i < 3; i++) line(ctx, sx + i * 8, sy + i * 12, sx + 126 + i * 2, sy + 10 + i * 5, rgba(rgb, 0.25), 0.8);
      const scan = (t * 0.04) % 125;
      line(ctx, sx + scan, sy - scan * 0.11, sx + scan + 4, sy + 32 - scan * 0.11, rgba(rgb, 0.9), 2);
      // Energy packets move along the cable.
      ctx.beginPath(); ctx.moveTo(sx + 135, sy + 24); ctx.bezierCurveTo(sx + 190, sy + 60, tx - 85, ground - 8, tx, ground - 8);
      stroke(ctx, rgba(rgb, 0.28), 1.1); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.0002 + i / 4) % 1;
        const x = mix(sx + 135, tx, p), y = mix(sy + 24, ground - 8, p) + Math.sin(p * Math.PI) * 16;
        dot(ctx, x, y, 2.3, rgba(rgb, 0.92), 10);
      }
      // Animated electrical spark around the hub.
      for (let i = 0; i < 5; i++) {
        const a = t * 0.001 + i * 1.26;
        const r = 25 + Math.sin(t * 0.003 + i) * 5;
        dot(ctx, tx + Math.cos(a) * r, ty + Math.sin(a) * r, 1.6, rgba(rgb, 0.82), 8);
      }
    }

    function sceneIot(ctx, w, h, rgb, t) {
      const tx = w * 0.69, ty = h * 0.38, base = h * 0.75;
      // Antenna mast with cross braces.
      polygon(ctx, [[tx - 31, base], [tx, ty - 25], [tx + 31, base]], rgba(rgb, 0.035), rgba(rgb, 0.55), 1.3);
      for (let i = 1; i < 5; i++) {
        const y = mix(ty - 25, base, i / 5), half = (i / 5) * 25;
        line(ctx, tx - half, y, tx + half, y, rgba(rgb, 0.32), 0.8);
        line(ctx, tx - half, y, tx + half, mix(y, base, 0.18), rgba(rgb, 0.24), 0.7);
      }
      dot(ctx, tx, ty - 25, 4, rgba(rgb, 0.95), 12);
      // Radar arcs and a rotating sweep beam.
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath(); ctx.arc(tx, ty - 25, i * 34, Math.PI * 1.12, Math.PI * 1.88);
        stroke(ctx, rgba(rgb, 0.29 - i * 0.035), 1); ctx.stroke();
      }
      const sweep = t * 0.00048;
      ctx.beginPath(); ctx.moveTo(tx, ty - 25); ctx.arc(tx, ty - 25, 142, sweep - 0.19, sweep + 0.03); ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.055); ctx.fill();
      line(ctx, tx, ty - 25, tx + Math.cos(sweep) * 142, ty - 25 + Math.sin(sweep) * 142, rgba(rgb, 0.54), 1.1);
      // Remote devices form a responsive network.
      const nodes = [[tx - 150, ty + 65], [tx + 145, ty + 38], [tx - 105, base - 7], [tx + 118, base - 14], [tx + 20, ty + 128]];
      nodes.forEach(([x, y], i) => {
        line(ctx, tx, ty - 25, x, y, rgba(rgb, 0.24), 0.9, [3, 5]);
        ctx.beginPath(); ctx.arc(x, y, 8 + Math.sin(t * 0.002 + i) * 1.8, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, 0.55), 1); ctx.stroke();
        dot(ctx, x, y, 2.5, rgba(rgb, 0.88), 7);
        const p = (t * 0.00019 + i / nodes.length) % 1;
        dot(ctx, mix(tx, x, p), mix(ty - 25, y, p), 2.2, rgba(rgb, 0.95), 10);
      });
      // Signal bars flicker at the lower edge.
      for (let i = 0; i < 12; i++) {
        const bh = 7 + Math.abs(Math.sin(t * 0.002 + i * 0.6)) * 25;
        roundedRect(ctx, w * 0.45 + i * 12, base + 22 - bh, 5, bh, 2, rgba(rgb, 0.25 + (i % 3) * 0.08), null);
      }
    }

    function scenePhysics(ctx, w, h, rgb, t) {
      const x1 = w * 0.62, y1 = h * 0.46, x2 = w * 0.79, y2 = h * 0.58;
      drawGear(ctx, x1, y1, 67, 14, t * 0.00035, rgb, 0.53);
      drawGear(ctx, x2, y2, 42, 10, -t * 0.00049, rgb, 0.43);
      // A working pendulum with a faint swing envelope.
      const px = w * 0.48, py = h * 0.20, angle = Math.sin(t * 0.0011) * 0.50;
      line(ctx, px - 34, py, px + 34, py, rgba(rgb, 0.32), 1.1);
      line(ctx, px, py, px + Math.sin(angle) * 142, py + Math.cos(angle) * 142, rgba(rgb, 0.58), 1.2);
      for (let a = -0.5; a <= 0.5; a += 0.1) {
        dot(ctx, px + Math.sin(a) * 142, py + Math.cos(a) * 142, 1.2, rgba(rgb, 0.18));
      }
      dot(ctx, px + Math.sin(angle) * 142, py + Math.cos(angle) * 142, 8, rgba(rgb, 0.75), 12);
      // Oscilloscope trace with a traveling cursor.
      const left = w * 0.43, top = h * 0.79, graphW = w * 0.43, graphH = 48;
      roundedRect(ctx, left - 12, top - graphH / 2 - 12, graphW + 24, graphH + 24, 6, rgba(rgb, 0.025), rgba(rgb, 0.18), 0.8);
      for (let i = 0; i < 5; i++) line(ctx, left, top - graphH / 2 + i * graphH / 4, left + graphW, top - graphH / 2 + i * graphH / 4, rgba(rgb, 0.10), 0.65, [2, 5]);
      ctx.beginPath();
      for (let i = 0; i <= 150; i++) {
        const x = left + graphW * i / 150;
        const y = top + Math.sin(i * 0.17 - t * 0.004) * 13 + Math.sin(i * 0.055 + t * 0.0015) * 8;
        if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      stroke(ctx, rgba(rgb, 0.68), 1.35); ctx.stroke();
      const cursorX = left + (t * 0.055) % graphW;
      line(ctx, cursorX, top - graphH / 2 - 7, cursorX, top + graphH / 2 + 7, rgba(rgb, 0.75), 1);
      dot(ctx, cursorX, top + Math.sin(((cursorX - left) / graphW * 150) * 0.17 - t * 0.004) * 13, 2.4, rgba(rgb, 0.95), 8);
    }

    function sceneSocial(ctx, w, h, rgb, t) {
      const cx = w * 0.69, cy = h * 0.48;
      const people = Array.from({ length: 8 }, (_, i) => {
        const a = i * Math.PI * 2 / 8 + t * 0.000045;
        const rx = 155 + Math.sin(t * 0.0003 + i) * 5;
        const ry = 102 + Math.cos(t * 0.0004 + i) * 5;
        return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
      });
      // Interpersonal web with packets traveling from person to person.
      people.forEach((point, i) => {
        const next = people[(i + 1) % people.length];
        const opposite = people[(i + 4) % people.length];
        line(ctx, point[0], point[1], next[0], next[1], rgba(rgb, 0.29), 1);
        if (i % 2 === 0) line(ctx, point[0], point[1], opposite[0], opposite[1], rgba(rgb, 0.14), 0.8, [3, 6]);
        const p = (t * 0.00016 + i / people.length) % 1;
        dot(ctx, mix(point[0], next[0], p), mix(point[1], next[1], p), 2.2, rgba(rgb, 0.94), 8);
      });
      people.forEach(([x, y], i) => {
        const pulse = Math.sin(t * 0.002 + i) * 1.2;
        ctx.beginPath(); ctx.arc(x, y - 7, 5 + pulse * 0.3, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, 0.73), 1); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y + 12, 10 + pulse, Math.PI, Math.PI * 2);
        stroke(ctx, rgba(rgb, 0.58), 1.2); ctx.stroke();
        dot(ctx, x, y - 7, 2.2, rgba(rgb, 0.9));
      });
      // Center of shared activity.
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(cx, cy, 19 + i * 17 + Math.sin(t * 0.001 + i) * 3, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, 0.28 - i * 0.05), 1); ctx.stroke();
      }
      dot(ctx, cx, cy, 4, rgba(rgb, 0.9), 12);
    }

    function sceneEnvironment(ctx, w, h, rgb, t) {
      const ground = h * 0.73, peakX = w * 0.72, peakY = h * 0.30;
      polygon(ctx, [[w * 0.33, ground], [w * 0.53, h * 0.43], [peakX, peakY], [w * 0.91, h * 0.50], [w, ground]], rgba(rgb, 0.055), rgba(rgb, 0.40), 1.2);
      polygon(ctx, [[w * 0.62, h * 0.43], [peakX, peakY], [w * 0.84, h * 0.42], [w * 0.77, h * 0.40]], rgba(rgb, 0.07), rgba(rgb, 0.25), 0.8);
      // Tree silhouettes with individually swaying branches.
      const trees = [[w * 0.48, ground - 2, 0.72], [w * 0.88, ground + 3, 0.92], [w * 0.57, ground + 5, 0.55]];
      trees.forEach(([x, y, scale], i) => {
        const sway = Math.sin(t * 0.00075 + i * 2) * 4;
        line(ctx, x, y, x + sway, y - 90 * scale, rgba(rgb, 0.55), 2);
        for (let b = 0; b < 4; b++) {
          const by = y - (24 + b * 16) * scale;
          const direction = b % 2 ? -1 : 1;
          line(ctx, x + sway * (b / 4), by, x + sway + direction * (18 + b * 3) * scale, by - 17 * scale, rgba(rgb, 0.40), 1.1);
          drawLeaf(ctx, x + sway + direction * (18 + b * 3) * scale, by - 17 * scale, 25 * scale, direction * -0.3, rgb, sway * 0.008);
        }
        drawLeaf(ctx, x + sway, y - 90 * scale, 33 * scale, -0.8, rgb, sway * 0.008);
      });
      // A narrow stream catches light as it winds through the foreground.
      ctx.beginPath(); ctx.moveTo(w * 0.40, ground + 30);
      ctx.bezierCurveTo(w * 0.58, ground - 4, w * 0.70, ground + 62, w * 0.98, ground + 22);
      stroke(ctx, rgba(rgb, 0.48), 2); ctx.stroke();
      for (let i = 0; i < 14; i++) {
        const p = (t * 0.00012 + i / 14) % 1;
        const x = mix(w * 0.40, w * 0.98, p);
        const y = ground + 30 + Math.sin(p * Math.PI * 2) * 18;
        line(ctx, x, y, x + 9, y - 1, rgba(rgb, 0.62), 1);
      }
      // Tiny drifting birds add a little life to the skyline.
      for (let i = 0; i < 3; i++) {
        const x = w * (0.40 + ((t * 0.000012 + i * 0.17) % 0.42));
        const y = h * (0.30 + i * 0.045) + Math.sin(t * 0.001 + i) * 5;
        ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.quadraticCurveTo(x - 2, y - 5, x, y); ctx.quadraticCurveTo(x + 3, y - 5, x + 7, y);
        stroke(ctx, rgba(rgb, 0.44), 1); ctx.stroke();
      }
    }

    function sceneLife(ctx, w, h, rgb, t) {
      const cx = w * 0.69, top = h * 0.22, span = h * 0.48, steps = 34;
      const strandA = [], strandB = [];
      for (let i = 0; i <= steps; i++) {
        const p = i / steps, y = top + p * span;
        const phase = p * Math.PI * 4.2 + t * 0.00115;
        strandA.push([cx + Math.sin(phase) * 65, y]);
        strandB.push([cx + Math.sin(phase + Math.PI) * 65, y]);
      }
      // Back strand first, then ladder rungs and the near strand.
      [strandB, strandA].forEach((strand, index) => {
        ctx.beginPath(); strand.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
        stroke(ctx, rgba(rgb, index ? 0.70 : 0.35), index ? 1.8 : 1.2); ctx.stroke();
      });
      for (let i = 0; i <= steps; i++) {
        const [ax, ay] = strandA[i], [bx, by] = strandB[i];
        const depth = (Math.cos(i / steps * Math.PI * 4.2 + t * 0.00115) + 1) / 2;
        line(ctx, ax, ay, bx, by, rgba(rgb, 0.16 + depth * 0.30), 0.8 + depth * 0.55);
        if (i % 2 === 0) {
          dot(ctx, ax, ay, 2.2 + depth, rgba(rgb, 0.90), depth * 8);
          dot(ctx, bx, by, 1.8, rgba(rgb, 0.48));
        }
      }
      // Cell-like satellites float around the helix on offset orbits.
      for (let i = 0; i < 5; i++) {
        const a = t * 0.00016 + i * Math.PI * 2 / 5;
        const x = cx + Math.cos(a) * (145 + Math.sin(t * 0.0005 + i) * 8);
        const y = h * 0.47 + Math.sin(a) * 105;
        ctx.beginPath(); ctx.arc(x, y, 13 + Math.sin(t * 0.002 + i) * 2, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, 0.43), 1); ctx.stroke();
        dot(ctx, x, y, 3, rgba(rgb, 0.76), 7);
        for (let k = 0; k < 3; k++) {
          const aa = a + k * Math.PI * 2 / 3;
          dot(ctx, x + Math.cos(aa) * 7, y + Math.sin(aa) * 7, 1.2, rgba(rgb, 0.58));
        }
      }
    }

    const SCENES = {
      'waste-treatment': sceneWaste,
      'special-needs': sceneSpecial,
      'functional-food': sceneFood,
      'entrepreneurship': sceneEntrepreneurship,
      'energy': sceneEnergy,
      'iot': sceneIot,
      'physics-engineering': scenePhysics,
      'applied-social': sceneSocial,
      'applied-environmental': sceneEnvironment,
      'applied-life': sceneLife
    };

    function drawSceneLayer(ctx, w, h, key, rgb, t, alpha) {
      if (!key || alpha <= 0.005) return;
      ctx.save(); ctx.globalAlpha *= alpha;
      drawAtmosphere(ctx, w, h, rgb, t);
      const draw = SCENES[key];
      if (draw) draw(ctx, w, h, rgb, t);
      // Tiny framing arc gives the composition a designed, editorial finish.
      ctx.beginPath(); ctx.arc(w * 0.69, h * 0.46, Math.min(w, h) * 0.31, -1.0, 0.85);
      stroke(ctx, rgba(rgb, 0.15), 0.8, [2, 7]); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }

    // ----- Ambient particle field -----
    let flowDir = 1;
    try {
      flowDir = sessionStorage.getItem('stoic_particle_exit_dir') === 'right' ? -1 : 1;
    } catch (_) {}

    const TOTAL_PARTICLES = Math.min(190, Math.max(110, Math.round(window.innerWidth / 8)));
    const MAGNETIC_COUNT = 54;
    const particles = Array.from({ length: TOTAL_PARTICLES }, (_, i) => {
      const magnetic = i < MAGNETIC_COUNT;
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.pow(Math.random(), 1.7) * 22;
      const x = Math.random() * fieldW;
      const y = Math.random() * fieldH;
      return {
        x, y, oldX: x, oldY: y,
        vx: (0.18 + Math.random() * 0.55) * flowDir,
        vy: (Math.random() - 0.5) * 0.18,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.8,
        size: magnetic ? 0.9 + Math.random() * 1.3 : 0.5 + Math.random() * 1.0,
        alpha: magnetic ? 0.38 + Math.random() * 0.35 : 0.12 + Math.random() * 0.22,
        magnetic,
        ox: Math.cos(angle) * radius,
        oy: Math.sin(angle) * radius,
        ease: 0.035 + Math.random() * 0.045
      };
    });

    function renderParticles(time, rgb, dt) {
      const ctx = particleCtx;
      ctx.clearRect(0, 0, fieldW, fieldH);
      const step = Math.min(dt / 16.67, 2.5);
      particles.forEach((p) => {
        p.oldX = p.x; p.oldY = p.y;
        let attracted = false;
        if (p.magnetic && mouse.active) {
          const dx = mouse.x - p.x, dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 235) {
            attracted = true;
            const tx = mouse.x + p.ox + Math.cos(time * 0.0018 + p.phase) * 2.2;
            const ty = mouse.y + p.oy + Math.sin(time * 0.0018 + p.phase) * 2.2;
            p.x += (tx - p.x) * p.ease * step;
            p.y += (ty - p.y) * p.ease * step;
          }
        }
        if (!attracted) {
          p.x += (p.vx + Math.sin(time * 0.00045 + p.phase) * 0.16) * step;
          p.y += (p.vy + Math.cos(time * 0.00055 + p.phase) * 0.12) * step;
          if (flowDir > 0 && p.x > fieldW + 10) { p.x = -10; p.y = Math.random() * fieldH; }
          if (flowDir < 0 && p.x < -10) { p.x = fieldW + 10; p.y = Math.random() * fieldH; }
          if (p.y < -10) p.y = fieldH + 10;
          if (p.y > fieldH + 10) p.y = -10;
        }
        const a = attracted ? Math.min(0.95, p.alpha + 0.32) : p.alpha;
        ctx.beginPath(); ctx.moveTo(p.oldX, p.oldY); ctx.lineTo(p.x, p.y);
        stroke(ctx, rgba(rgb, a * (attracted ? 0.8 : 0.25)), attracted ? 1 : 0.65); ctx.stroke();
        dot(ctx, p.x, p.y, p.size * (attracted ? 1.35 : 1), rgba(rgb, a), attracted ? 9 : 0);
      });

      // Magnetic micro-constellation only appears around the pointer.
      if (mouse.active) {
        const nearby = particles.filter((p) => p.magnetic && Math.hypot(p.x - mouse.x, p.y - mouse.y) < 125);
        for (let i = 0; i < nearby.length; i++) {
          for (let j = i + 1; j < nearby.length; j++) {
            const a = nearby[i], b = nearby[j], dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (dist < 55) line(ctx, a.x, a.y, b.x, b.y, rgba(rgb, (1 - dist / 55) * 0.16), 0.65);
          }
        }
      }

      // Pointer ripples expand, fade and disappear.
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; r.age += step;
        const p = r.age / r.life;
        if (p >= 1) { ripples.splice(i, 1); continue; }
        ctx.beginPath(); ctx.arc(r.x, r.y, 8 + p * 66, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, (1 - p) * 0.30), 1); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x, r.y, 3 + p * 22, 0, Math.PI * 2);
        stroke(ctx, rgba(rgb, (1 - p) * 0.12), 0.7); ctx.stroke();
      }
    }

    function animate(time) {
      const dt = lastTime ? Math.min(time - lastTime, 40) : 16.67;
      lastTime = time; frame++;
      const ease = 1 - Math.pow(0.94, dt / 16.67);
      currentColor.r = mix(currentColor.r, targetColor.r, ease);
      currentColor.g = mix(currentColor.g, targetColor.g, ease);
      currentColor.b = mix(currentColor.b, targetColor.b, ease);
      const rgb = {
        r: Math.round(currentColor.r),
        g: Math.round(currentColor.g),
        b: Math.round(currentColor.b)
      };
      if (spotlight) spotlight.style.setProperty('--spot-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);

      sceneMix = Math.min(1, sceneMix + dt / (reduceMotion ? 1100 : 650));
      sceneCtx.clearRect(0, 0, sceneW, sceneH);
      if (previousSceneKey && sceneMix < 1) {
        drawSceneLayer(sceneCtx, sceneW, sceneH, previousSceneKey, rgb, time, 1 - sceneMix);
      }
      if (activeSceneKey) {
        drawSceneLayer(sceneCtx, sceneW, sceneH, activeSceneKey, rgb, time, previousSceneKey ? sceneMix : 1);
      }
      if (sceneMix >= 1) previousSceneKey = null;
      renderParticles(time, rgb, dt);

      // The scene idles gently even without an active category; particles remain alive.
      requestAnimationFrame(animate);
    }

    // Start with the same low-contrast blue atmosphere used by the page's original design.
    requestAnimationFrame(animate);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
