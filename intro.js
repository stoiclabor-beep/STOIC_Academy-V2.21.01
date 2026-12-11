(function () {
  window.addEventListener('load', () => {
    const languages = [
      "思想家", "мыслитель", "cogitator", "στοχαστής", "思想家",
      "مفكر", "विचारक", "Denker", "ꦥꦩꦶꦏꦶꦂ", "사상가", "tänkare",
      "myśleciel", "düşünür", "pensatore", "STOIC"
    ];

    const titleEl = document.getElementById('title-text');
    const subEl = document.getElementById('typewriter-sub');
    const yearEl = document.getElementById('year-text');

    if (!titleEl || !subEl || !yearEl) return;

    const START_DELAY = 1000;
    const TOTAL_ANIM_DURATION = 2300;

    let langIndex = 0;
    let subIndex = 0;
    const subText = "Student Invention & Inquiry\nConsortium";
    let startTime;

    // --- 1. ANIMASI GANTI BAHASA ---
    function loopLanguages() {
      const elapsed = Date.now() - startTime;

      if (elapsed >= TOTAL_ANIM_DURATION) {
        // 1. Kunci teks utama di STOIC & bersihkan kursor ketik
        titleEl.textContent = "STOIC";
        subEl.innerHTML = subText.replace(/\n/g, '<br>');

        // 2. Fade-in untuk EST 2026
        setTimeout(() => {
          yearEl.style.opacity = '1';
        }, 200);

        // 3. Idle sebentar (1.5 detik) setelah semua animasi beres, lalu fade out ke layar gelap
        setTimeout(() => {
          const introEl = document.querySelector('.intro');
          if (introEl) introEl.classList.add('hide');

          // 4. Tunggu layar gelap penuh (1.1 detik), baru pindah ke home.html
          setTimeout(() => {
            window.location.replace('home.html');
          }, 1100);
        }, 1500);

        return;
      }

      titleEl.textContent = languages[langIndex];
      langIndex = (langIndex + 1) % languages.length;
      setTimeout(loopLanguages, 60);
    }

    // --- 2. ANIMASI MESIN KETIK ---
    function typeWriter() {
      const elapsed = Date.now() - startTime;

      if (elapsed >= TOTAL_ANIM_DURATION - 100) {
        subEl.innerHTML = subText.replace(/\n/g, '<br>');
        return;
      }

      if (subIndex < subText.length) {
        const currentText = subText.substring(0, subIndex + 1);
        subEl.innerHTML = currentText.replace(/\n/g, '<br>') + '<span class="cursor"></span>';
        subIndex++;
        setTimeout(typeWriter, 35);
      }
    }

    // === MULAI ===
    setTimeout(() => {
      startTime = Date.now();
      loopLanguages();
      typeWriter();
    }, START_DELAY);
  });
})();