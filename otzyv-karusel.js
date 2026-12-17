/*!
 * Otzyv_karusel_karty — 3D-карусель отзывов (coverflow) на чистом JS.
 * Без библиотек и сборки. CSS — в otzyv-karusel.css, пример — в demo.html.
 *
 * Подключение:
 *   <link rel="stylesheet" href="otzyv-karusel.css">
 *   <div class="ok-karusel" data-ok-karusel> ... разметка ... </div>
 *   <script src="otzyv-karusel.js"></script>
 * Скрипт сам находит все [data-ok-karusel] на странице.
 * Вручную: window.OtzyvKarusel.mount(элемент) → { go, next, prev, refresh }.
 */
(function () {
  'use strict';

  var instances = [];

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function num(v, fallback) {
    var n = parseFloat(v);
    return isFinite(n) ? n : fallback;
  }

  function mount(root) {
    if (!root) return null;
    if (root.__ok) return root.__ok;

    var viewport = root.querySelector('.ok-viewport');
    var track = root.querySelector('.ok-track');
    if (!viewport || !track) return null;

    var slides = Array.prototype.slice.call(track.children).filter(function (el) {
      return el.classList && el.classList.contains('ok-slide');
    });
    if (!slides.length) return null;

    var prevBtn = root.querySelector('.ok-arrow--prev');
    var nextBtn = root.querySelector('.ok-arrow--next');
    var dotsBox = root.querySelector('.ok-dots');
    var live = root.querySelector('.ok-live');
    var n = slides.length;

    // один отзыв — карусель не нужна, показываем карточку как есть
    if (n < 2) {
      root.classList.add('ok-ready', 'ok-single');
      var singleApi = { go: function () {}, next: function () {}, prev: function () {}, refresh: function () {} };
      root.__ok = singleApi;
      return singleApi;
    }

    // --- настройки: можно менять через data-ok-* на .ok-karusel ----------
    var opt = {
      spacing: num(root.getAttribute('data-ok-spacing'), 0.66),          // шаг между карточками (в ширинах карточки)
      spacingMobile: num(root.getAttribute('data-ok-spacing-mobile'), 0.84),
      rot: num(root.getAttribute('data-ok-rot'), 30),                   // поворот боковой карточки, градусы
      maxRot: num(root.getAttribute('data-ok-max-rot'), 56),
      depth: num(root.getAttribute('data-ok-depth'), 110),              // уход вглубь за шаг, px
      scaleDrop: num(root.getAttribute('data-ok-scale-drop'), 0.05),    // уменьшение за шаг
      minScale: num(root.getAttribute('data-ok-min-scale'), 0.8),
      visible: num(root.getAttribute('data-ok-visible'), 2.7),          // дальше этого — карточка скрыта
      blurFrom: num(root.getAttribute('data-ok-blur-from'), 0.9),
      blurMax: num(root.getAttribute('data-ok-blur-max'), 2.4),
      start: Math.round(num(root.getAttribute('data-ok-start'), 0))
    };

    var active = clamp(opt.start, 0, n - 1);
    var pos = active;     // плавающая позиция: 1.3 = между 2-й и 3-й карточкой
    var pitch = 320;      // шаг в px, пересчитывается в layout()
    var drag = null;      // состояние перетаскивания
    var suppressClick = false;

    // --- точки-индикаторы ------------------------------------------------
    var dots = [];
    if (dotsBox) {
      dotsBox.innerHTML = '';
      slides.forEach(function (slide, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ok-dot';
        var author = slide.querySelector('.ok-card__meta b');
        b.setAttribute('aria-label', 'Отзыв ' + (i + 1) + (author ? ': ' + author.textContent.trim() : ''));
        b.addEventListener('click', function () { go(i); });
        dotsBox.appendChild(b);
        dots.push(b);
      });
    }

    // --- доступность: слайды и озвучка -----------------------------------
    slides.forEach(function (slide, i) {
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'слайд');
      slide.setAttribute('aria-label', (i + 1) + ' из ' + n);
    });
    if (!viewport.hasAttribute('tabindex')) viewport.setAttribute('tabindex', '0');

    function announce() {
      if (!live) return;
      var author = slides[active].querySelector('.ok-card__meta b');
      live.textContent = 'Отзыв ' + (active + 1) + ' из ' + n + (author ? ', ' + author.textContent.trim() : '');
    }

    function updateControls() {
      dots.forEach(function (d, i) {
        if (i === active) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      if (prevBtn) prevBtn.disabled = active <= 0;
      if (nextBtn) nextBtn.disabled = active >= n - 1;
      announce();
    }

    // --- расстановка карточек под позицию p ------------------------------
    function render(p) {
      for (var i = 0; i < n; i++) {
        var d = i - p;
        var a = Math.abs(d);
        var s = slides[i];
        var st = s.style;
        var x = d * pitch;
        var z = -Math.min(a, 3) * opt.depth;
        var ry = (d < 0 ? -1 : 1) * Math.min(a * opt.rot, opt.maxRot);
        var sc = Math.max(opt.minScale, 1 - a * opt.scaleDrop);
        var op = a >= opt.visible ? 0 : Math.max(0, 1 - Math.max(0, a - 0.9) * 0.55);
        var blur = a <= opt.blurFrom ? 0 : Math.min(opt.blurMax, (a - opt.blurFrom) * 2.2);

        st.setProperty('--ok-x', x.toFixed(2) + 'px');
        st.setProperty('--ok-z', z.toFixed(2) + 'px');
        st.setProperty('--ok-ry', ry.toFixed(2) + 'deg');
        st.setProperty('--ok-s', sc.toFixed(4));
        st.setProperty('--ok-o', op.toFixed(3));
        st.setProperty('--ok-blur', blur.toFixed(2) + 'px');
        st.setProperty('--ok-zi', String(100 - Math.round(a * 10)));

        var off = a >= opt.visible;
        var isCurrent = i === active;
        s.classList.toggle('is-off', off);
        s.classList.toggle('is-current', isCurrent);
        if (isCurrent && !off) s.removeAttribute('aria-hidden');
        else s.setAttribute('aria-hidden', 'true');
      }
    }

    // --- размеры: ширина карточки, шаг, высота сцены ---------------------
    function layout() {
      var vw = viewport.clientWidth || root.clientWidth || 0;
      var cardW = slides[0].offsetWidth || 320;
      pitch = cardW * (vw < 620 ? opt.spacingMobile : opt.spacing);
      var maxH = 0;
      for (var i = 0; i < n; i++) {
        var h = slides[i].offsetHeight;
        if (h > maxH) maxH = h;
      }
      track.style.height = maxH + 'px';
      render(pos);
    }

    var raf = 0;
    function scheduleLayout() {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = 0; layout(); });
    }

    // --- переход к отзыву ------------------------------------------------
    function go(i) {
      i = clamp(Math.round(i), 0, n - 1);
      if (i === active) { pos = active; render(pos); return; }
      active = i;
      pos = active;
      render(pos);
      updateControls();
    }

    // --- перетаскивание мышкой и пальцем ---------------------------------
    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (drag) return;
      if (e.target.closest && e.target.closest('button, a, input, textarea, select, label')) return;
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startPos: pos,
        moved: false,
        lastX: e.clientX,
        lastT: performance.now(),
        vel: 0
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', cancelDrag);
    }

    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;

      if (!drag.moved) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        // вертикальный жест — это прокрутка страницы, не мешаем ей
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) { cancelDrag(); return; }
        drag.moved = true;
        root.classList.add('is-dragging');
      }

      e.preventDefault();
      var raw = drag.startPos - dx / pitch;
      // за краями — небольшое сопротивление, как у туго натянутой ленты
      if (raw < 0) raw = raw * 0.28;
      else if (raw > n - 1) raw = (n - 1) + (raw - (n - 1)) * 0.28;
      pos = raw;

      var now = performance.now();
      var dt = now - drag.lastT;
      if (dt > 0) {
        var v = (e.clientX - drag.lastX) / dt; // px/ms, влево — с минусом
        drag.vel = drag.vel * 0.6 + v * 0.4;
        drag.lastX = e.clientX;
        drag.lastT = now;
      }

      render(pos);
      suppressClick = true;
    }

    function detachDrag() {
      drag = null;
      root.classList.remove('is-dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', cancelDrag);
    }

    function cancelDrag() {
      if (!drag) return;
      var moved = drag.moved;
      detachDrag();
      if (!moved) return;
      // без инерции: возвращаемся к ближайшему отзыву
      var target = clamp(Math.round(pos), 0, n - 1);
      active = target;
      pos = active;
      render(pos);
      updateControls();
    }

    function finishDrag() {
      if (!drag) return;
      var moved = drag.moved;
      var vel = drag.vel;
      var from = pos;
      detachDrag();
      if (!moved) return;

      // инерция: скорость * ~190 мс, не больше 1,6 карточки
      var shift = clamp(-vel * 190 / pitch, -1.6, 1.6);
      var target = clamp(Math.round(from + shift), 0, n - 1);
      active = target;
      pos = active;
      render(pos);
      updateControls();

      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 60);
    }

    // клик по боковой карточке — перейти к ней
    function onClick(e) {
      if (suppressClick) return;
      var slide = e.target.closest ? e.target.closest('.ok-slide') : null;
      if (!slide) return;
      var i = slides.indexOf(slide);
      if (i > -1 && i !== active) go(i);
    }

    // клавиатура: ← → Home End
    function onKey(e) {
      var k = e.key;
      if (k === 'ArrowLeft') go(active - 1);
      else if (k === 'ArrowRight') go(active + 1);
      else if (k === 'Home') go(0);
      else if (k === 'End') go(n - 1);
      else return;
      e.preventDefault();
    }

    // --- подключаем обработчики ------------------------------------------
    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });
    track.addEventListener('click', onClick);
    root.addEventListener('keydown', onKey);
    if (prevBtn) prevBtn.addEventListener('click', function () { go(active - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(active + 1); });
    window.addEventListener('resize', scheduleLayout);

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(scheduleLayout);
      slides.forEach(function (s) { ro.observe(s); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleLayout);

    // --- первый запуск ---------------------------------------------------
    root.classList.add('ok-ready');
    layout();
    updateControls();

    // плавность включаем после первой расстановки кадров
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.add('ok-anim'); });
    });

    var api = {
      go: go,
      next: function () { go(active + 1); },
      prev: function () { go(active - 1); },
      refresh: scheduleLayout,
      root: root
    };
    root.__ok = api;
    instances.push(api);
    return api;
  }

  function init() {
    var list = document.querySelectorAll('[data-ok-karusel]');
    for (var i = 0; i < list.length; i++) mount(list[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.OtzyvKarusel = {
    mount: mount,
    init: init,
    instances: instances
  };
})();
