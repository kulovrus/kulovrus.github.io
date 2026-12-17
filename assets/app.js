/* Portfolio interactions — no dependencies */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const mq = (q) => window.matchMedia(q).matches;
  const reduced = mq('(prefers-reduced-motion: reduce)');
  const finePointer = mq('(hover: hover) and (pointer: fine)');
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const autoplayOK = !reduced && !saveData;
  const WORKS = JSON.parse($('#works-data').textContent);
  const I18N = JSON.parse($('#i18n').textContent);
  const root = document.documentElement;
  let lbOpen = false;

  /* ---------- split headings into words ---------- */
  function split(el) {
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w';
            const s = document.createElement('span'); s.textContent = part; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    walk(el);
  }
  $$('[data-split]').forEach(split);

  /* ---------- reveal on scroll ---------- */
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add(e.target.hasAttribute('data-split') ? 'split-in' : 'in');
      revealIO.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  // stagger siblings
  $$('[data-reveal]').forEach((el) => {
    const sibs = Array.from(el.parentElement.children).filter((c) => c.hasAttribute('data-reveal'));
    const idx = sibs.indexOf(el);
    if (idx > 0) el.style.setProperty('--d', Math.min(idx, 6) * 0.08 + 's');
  });
  const startReveal = () => $$('[data-reveal],[data-split]').forEach((el) => revealIO.observe(el));
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(startReveal));
  setTimeout(startReveal, 1200); // safety net

  /* ---------- lazy preview videos (cards) ---------- */
  const load = (v) => { if (!v.src && v.dataset.src) { v.src = v.dataset.src; } };
  const tryPlay = (v) => { load(v); const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  const markPlaying = (v, holder) => {
    v.addEventListener('playing', () => holder.classList.add('is-playing'));
    v.addEventListener('pause', () => holder.classList.remove('is-playing'));
  };
  const cardVideos = $$('.card-video');
  cardVideos.forEach((v) => markPlaying(v, v.closest('.card')));
  if (autoplayOK) {
    const vidIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const v = e.target;
        if (e.isIntersecting && e.intersectionRatio >= 0.35) tryPlay(v); else if (!v.paused) v.pause();
      });
    }, { threshold: [0, 0.35] });
    cardVideos.forEach((v) => vidIO.observe(v));
  } else if (finePointer) {
    cardVideos.forEach((v) => {
      const c = v.closest('.card');
      c.addEventListener('pointerenter', () => tryPlay(v));
      c.addEventListener('pointerleave', () => v.pause());
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) $$('video').forEach((v) => { if (!v.closest('.lb')) v.pause(); });
  });

  /* ---------- hero stage ---------- */
  const stage = $('#stage');
  const screens = stage ? $$('.screen', stage) : [];
  let cur = 0, timer = null, stageVisible = true;
  const DUR = 7000;
  function layout() {
    const n = screens.length;
    screens.forEach((s, i) => {
      let d = i - cur;
      if (d > n / 2) d -= n; if (d < -n / 2) d += n;
      s.className = 'screen' + ({ 0: ' is-center', '-1': ' is-prev', 1: ' is-next', '-2': ' is-prev2', 2: ' is-next2' }[d] || '');
      s.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
      s.tabIndex = d === 0 ? 0 : -1;
      const v = $('video', s);
      if (d === 0) {
        if (autoplayOK && stageVisible) tryPlay(v);
        if (Math.abs(d) <= 1) load(v);
      } else {
        v.pause();
        if (Math.abs(d) === 1) setTimeout(() => load(v), 600); // preload neighbours
      }
    });
    const cnt = $('.stage-count', stage);
    if (cnt) cnt.innerHTML = '<b>' + String(cur + 1).padStart(2, '0') + '</b> / <span>' + String(n).padStart(2, '0') + '</span>';
    restartTimer();
  }
  function go(step) { cur = (cur + step + screens.length) % screens.length; layout(); }
  function restartTimer() {
    clearTimeout(timer);
    screens.forEach((s) => s.classList.remove('is-timing'));
    if (!autoplayOK || !stageVisible || document.hidden || lbOpen) return;
    const c = screens[cur];
    void c.offsetWidth; // restart CSS progress animation
    c.style.setProperty('--dur', DUR + 'ms');
    c.classList.add('is-timing');
    timer = setTimeout(() => go(1), DUR);
  }
  if (screens.length) {
    screens.forEach((s) => {
      markPlaying($('video', s), s);
      s.addEventListener('click', () => {
        if (stage.dataset.swiped === '1') return;
        const i = screens.indexOf(s);
        if (i === cur) openLB(s.dataset.id, screens.map((x) => x.dataset.id));
        else { cur = i; layout(); }
      });
    });
    $$('[data-stage]', stage).forEach((b) => b.addEventListener('click', () => go(b.dataset.stage === 'next' ? 1 : -1)));
    // swipe
    let sx = null, sy = null;
    stage.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; stage.dataset.swiped = '0'; });
    stage.addEventListener('pointerup', (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { stage.dataset.swiped = '1'; go(dx < 0 ? 1 : -1); setTimeout(() => (stage.dataset.swiped = '0'), 50); }
      sx = null;
    });
    stage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1);
    });
    new IntersectionObserver(([e]) => {
      stageVisible = e.isIntersecting;
      const v = $('video', screens[cur]);
      if (stageVisible && autoplayOK) tryPlay(v); else v.pause();
      restartTimer();
    }, { threshold: 0.2 }).observe(stage);
    document.addEventListener('visibilitychange', restartTimer);
    layout();
  }

  /* ---------- selected rail: drag to scroll ---------- */
  const rail = $('#rail');
  if (rail) {
    let down = false, startX = 0, startL = 0, moved = 0, lastX = 0, vel = 0, raf = 0;
    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = 0; startX = lastX = e.clientX; startL = rail.scrollLeft; vel = 0; cancelAnimationFrame(raf);
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX; moved = Math.max(moved, Math.abs(dx));
      if (moved > 6) rail.classList.add('is-dragging');
      rail.scrollLeft = startL - dx; vel = e.clientX - lastX; lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return; down = false;
      const glide = () => { if (Math.abs(vel) < 0.5) { rail.classList.remove('is-dragging'); return; } rail.scrollLeft -= vel; vel *= 0.93; raf = requestAnimationFrame(glide); };
      if (moved > 6) { glide(); } else rail.classList.remove('is-dragging');
    });
    rail.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
    const step = () => Math.max(rail.clientWidth * 0.7, 300);
    $$('[data-rail]').forEach((b) => b.addEventListener('click', () => rail.scrollBy({ left: b.dataset.rail === 'next' ? step() : -step(), behavior: 'smooth' })));
  }

  /* ---------- justified rows: every work keeps its own aspect ratio ---------- */
  const grid = $('#grid');
  function justify() {
    if (!grid) return;
    const cs = getComputedStyle(grid);
    const W = grid.clientWidth, gap = parseFloat(cs.columnGap) || 12, H = parseFloat(cs.getPropertyValue('--h')) || 300;
    const cards = $$('.card', grid).filter((c) => !c.hidden);
    const narrow = W < 700;
    let row = [], sum = 0, order = 0;
    const place = (items, h, free) => items.forEach((c) => {
      c.style.setProperty('--w', Math.min(free, Math.floor(c._r * h)) + 'px');
      c.style.order = order++;
    });
    const flush = (last) => {
      if (!row.length) return;
      const free = W - gap * (row.length - 1);
      let h = free / sum;
      if (last && h > H * 1.15) h = H; // don't blow up a half-empty last row
      place(row, h, free);
      row = []; sum = 0;
    };
    cards.forEach((c) => {
      c._r = c._r || parseFloat(c.style.getPropertyValue('--r')) || 1;
      // on phones, wide store-screen sets get a row of their own so vertical videos beside them don't shrink to slivers
      if (narrow && c._r > 1.9) { place([c], W / c._r, W); return; }
      row.push(c); sum += c._r;
      if (sum * H + gap * (row.length - 1) >= W) flush(false);
    });
    flush(true);
    grid.classList.add('is-justified');
  }
  if (grid) {
    justify();
    if ('ResizeObserver' in window) {
      let rw = grid.clientWidth;
      new ResizeObserver(() => { if (grid.clientWidth !== rw) { rw = grid.clientWidth; justify(); } }).observe(grid);
    } else addEventListener('resize', justify);
  }

  /* ---------- filters ---------- */
  const chips = $$('.filters .chip');
  let activeFilter = 'all';
  function applyFilter(f, animate = true) {
    if (!grid) return;
    activeFilter = f;
    chips.forEach((c) => c.classList.toggle('is-on', c.dataset.filter === f));
    const [kind, val] = f.split(':');
    const match = (c) => f === 'all' || (kind === 'fmt' ? c.dataset.fmt === val : c.dataset.tags.split(' ').includes(val));
    const doIt = () => {
      let shown = 0;
      $$('.card', grid).forEach((c) => { const ok = match(c); c.hidden = !ok; if (ok) shown++; });
      $('.grid-empty').hidden = shown > 0;
      justify();
      requestAnimationFrame(() => requestAnimationFrame(() => grid.classList.remove('is-switching')));
    };
    if (animate && !reduced) { grid.classList.add('is-switching'); setTimeout(doIt, 280); } else doIt();
  }
  chips.forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter)));
  $$('[data-jump]').forEach((a) => a.addEventListener('click', () => applyFilter(a.dataset.jump, false)));

  /* ---------- lightbox ---------- */
  const lb = $('#lb'), lbMedia = $('#lb-media');
  let lbList = [], lbIdx = 0, lastFocus = null;
  function renderLB() {
    const id = lbList[lbIdx], w = WORKS[id];
    if (!w) return;
    lbMedia.innerHTML = '';
    lbMedia.classList.remove('is-pan');
    const pfx = document.querySelector('link[rel=stylesheet]').getAttribute('href').startsWith('../') ? '../' : '';
    if (w.fmt === 'motion') {
      const v = document.createElement('video');
      v.src = pfx + w.full; v.poster = pfx + w.poster; v.controls = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('playsinline', ''); v.preload = 'auto';
      lbMedia.appendChild(v);
      const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => {}); });
    } else {
      const img = document.createElement('img');
      img.src = pfx + w.full; img.alt = w.title; img.decoding = 'async';
      lbMedia.appendChild(img);
      // very wide store-screen sets: let phones pan horizontally instead of shrinking to a strip
      if (w.r > 1.9 && window.innerWidth < 900) lbMedia.classList.add('is-pan');
    }
    $('#lb-title').textContent = w.title;
    $('#lb-spec').textContent = [w.spec].concat(w.tagLabels).join(' · ');
    $('#lb-count').textContent = String(lbIdx + 1).padStart(2, '0') + ' / ' + String(lbList.length).padStart(2, '0');
    history.replaceState(null, '', '#w=' + id);
  }
  function openLB(id, list) {
    lbList = list && list.length ? list : Object.keys(WORKS);
    lbIdx = Math.max(0, lbList.indexOf(id));
    lastFocus = document.activeElement;
    lbOpen = true; restartTimer();
    $$('video').forEach((v) => v.pause());
    renderLB();
    if (typeof lb.showModal === 'function') lb.showModal(); else lb.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    cursorHide(true);
  }
  function closeLB() {
    if (!lbOpen) return;
    lbOpen = false;
    lbMedia.innerHTML = '';
    if (lb.open && typeof lb.close === 'function') lb.close(); else lb.removeAttribute('open');
    document.body.style.overflow = '';
    history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
    cursorHide(false);
    // resume visible previews
    if (screens.length) layout();
    cardVideos.forEach((v) => { const r = v.getBoundingClientRect(); if (autoplayOK && r.top < innerHeight && r.bottom > 0) tryPlay(v); });
  }
  const lbStep = (s) => { lbIdx = (lbIdx + s + lbList.length) % lbList.length; renderLB(); };
  $$('[data-lb]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.lb; if (a === 'close') closeLB(); else lbStep(a === 'next' ? 1 : -1);
  }));
  lb.addEventListener('cancel', (e) => { e.preventDefault(); closeLB(); });
  lb.addEventListener('click', (e) => { if (e.target === lbMedia) closeLB(); });
  document.addEventListener('keydown', (e) => {
    if (!lbOpen) return;
    if (e.key === 'ArrowRight') lbStep(1); else if (e.key === 'ArrowLeft') lbStep(-1); else if (e.key === 'Escape') closeLB();
  });
  let lsx = null, lsy = null;
  lbMedia.addEventListener('touchstart', (e) => { lsx = e.touches[0].clientX; lsy = e.touches[0].clientY; }, { passive: true });
  lbMedia.addEventListener('touchend', (e) => {
    if (lsx === null || lbMedia.classList.contains('is-pan')) return;
    const dx = e.changedTouches[0].clientX - lsx, dy = e.changedTouches[0].clientY - lsy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) lbStep(dx < 0 ? 1 : -1);
    else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5) closeLB();
    lsx = null;
  });

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (!card || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const scope = card.closest('.grid, .rail');
    const list = scope ? $$('.card', scope).filter((c) => !c.hidden)
      .sort((a, b) => (+a.style.order || 0) - (+b.style.order || 0)).map((c) => c.dataset.id) : [card.dataset.id];
    openLB(card.dataset.id, list);
  });
  $$('[data-showreel]').forEach((b) => b.addEventListener('click', () => {
    lbList = []; lbOpen = true; lb.showModal(); document.body.style.overflow = 'hidden';
    lbMedia.innerHTML = '<video src="' + b.dataset.showreel + '" controls autoplay playsinline></video>';
    $('#lb-title').textContent = b.textContent; $('#lb-spec').textContent = ''; $('#lb-count').textContent = '';
  }));
  // deep link: #w=<id>
  const hashId = (location.hash.match(/^#w=([\w-]+)/) || [])[1];
  if (hashId && WORKS[hashId]) setTimeout(() => openLB(hashId, $$('#grid .card').map((c) => c.dataset.id)), 300);
  // keep the open work when switching language
  $$('[data-lang-switch]').forEach((a) => a.addEventListener('click', () => {
    if (location.hash.startsWith('#w=')) a.href = a.getAttribute('href').split('#')[0] + location.hash;
  }));

  /* ---------- nav ---------- */
  const nav = $('#nav');
  let lastY = scrollY, ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY;
      nav.classList.toggle('is-scrolled', y > 20);
      nav.classList.toggle('is-hidden', y > 400 && y > lastY + 4);
      if (y < lastY - 4) nav.classList.remove('is-hidden');
      lastY = y; ticking = false;
    });
  }, { passive: true });

  /* ---------- cast: background characters fade in and drift slightly on scroll ---------- */
  const castEls = $$('[data-cast]');
  if (castEls.length) {
    const visible = new Set();
    const castIO = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); visible.add(e.target); } else visible.delete(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    castEls.forEach((el) => castIO.observe(el));
    if (!reduced) {
      let castTick = false;
      const drift = () => {
        castTick = false;
        const vh = innerHeight;
        visible.forEach((el) => {
          const r = el.getBoundingClientRect();
          const off = (r.top + r.height / 2 - vh / 2) / vh; // -1…1 around the viewport centre
          el.style.setProperty('--py', (off * -60).toFixed(1) + 'px');
        });
      };
      addEventListener('scroll', () => { if (!castTick) { castTick = true; requestAnimationFrame(drift); } }, { passive: true });
      drift();
    }
  }

  /* ---------- custom cursor (mouse only) ---------- */
  const cursor = $('#cursor');
  let cursorHide = () => {};
  if (finePointer && !reduced && cursor) {
    root.classList.add('has-cursor');
    const dot = cursor.firstElementChild;
    let x = -100, y = -100, cx = -100, cy = -100;
    addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
    const loop = () => { cx += (x - cx) * 0.22; cy += (y - cy) * 0.22; cursor.style.transform = 'translate(' + cx + 'px,' + cy + 'px)'; requestAnimationFrame(loop); };
    loop();
    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest('[data-cursor]');
      if (t) {
        const card = e.target.closest('.card');
        const key = card ? card.dataset.cursor : t.dataset.cursor;
        dot.textContent = I18N[key] || ''; cursor.classList.add('is-label');
      } else if (e.target.closest('.screen.is-center')) { dot.textContent = I18N.play; cursor.classList.add('is-label'); }
      else { dot.textContent = ''; cursor.classList.remove('is-label'); }
      cursor.classList.toggle('is-hidden', !!e.target.closest('a:not(.card):not(.contact-link),button:not(.screen),.chip,input'));
    });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    cursorHide = (h) => cursor.classList.toggle('is-hidden', h);
  }
})();
