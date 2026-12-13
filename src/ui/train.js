// WDTrain — the three trains of the internship rail, and how they move: wheels that turn with the distance,
// cars that sway, smoke, sleepers that rise under the pointer, and a train that can be pulled along and rolls back to today.
const WDTrain = (() => {
  // colours are classes (tr-red, tr-yellow ...) so each train follows the day and night palettes
  const wheel = (x, y, r, c) => '<g class="tr-wheel" data-r="' + r + '"><circle class="tr-' + c + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>'
    + '<path class="tr-line" d="M' + (x - r + 2) + ' ' + y + 'h' + (2 * r - 4) + 'M' + x + ' ' + (y - r + 2) + 'v' + (2 * r - 4) + '"/></g>';
  const box = (x, y, w, hh, r, c) => '<rect class="tr-' + c + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="' + r + '"/>';
  const shape = (d, c) => '<path class="tr-' + c + '" d="' + d + '"/>';
  const dot = (x, y, r, c) => '<circle class="tr-' + c + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
  const car = (...parts) => '<g class="tr-car">' + parts.join('') + '</g>';
  const link = (x, y) => '<path class="tr-link" d="M' + x + ' ' + y + 'h8"/>';
  const svg = (w, hh, body) => '<svg class="tr-svg" width="' + w + '" height="' + hh + '" viewBox="0 0 ' + w + ' ' + hh + '" aria-hidden="true">' + body + '</svg>';

  const metroCar = (o) => car(box(o + 1, 8, 48, 27, 5, 'cream'), shape('M' + (o + 2) + ' 25.500h46v5h-46z', 'band'),
    box(o + 6, 12, 9, 9, 2, 'glass'), box(o + 19, 12, 11, 20, 1.5, 'grey'), '<path class="tr-line" d="M' + (o + 24.5) + ' 12v20"/>', box(o + 34, 12, 9, 9, 2, 'glass'),
    wheel(o + 12, 38, 4, 'grey'), wheel(o + 38, 38, 4, 'grey'));

  // w, h: size of the drawing; stack: where smoke leaves; lamp: height of the headlight
  const KINDS = {
    steam: { label: 'หัวรถจักรไอน้ำ', w: 148, h: 47, stack: [128, 3], lamp: 25, svg: () => svg(148, 47,
      link(40, 37) + link(82, 37)
      + car(box(2, 18, 39, 20, 4, 'red'), box(1, 14, 42, 5, 2.5, 'cream'), box(8, 22, 9, 8, 2, 'glass'), box(24, 22, 9, 8, 2, 'glass'), wheel(11, 41, 5, 'cream'), wheel(32, 41, 5, 'cream'))
      + car(shape('M50 24q8-9 16-4q9-5 14 4z', 'coal'), box(47, 23, 36, 15, 3, 'yellow'), wheel(56, 41, 5, 'cream'), wheel(74, 41, 5, 'cream'))
      + car(box(89, 10, 20, 28, 3, 'blue'), box(86, 6, 26, 5, 2.5, 'red'), box(93, 14, 11, 9, 2, 'cream'), box(109, 19, 28, 17, 7, 'blue'),
        '<path class="tr-line" d="M117 19v17M126 19v17"/>', box(124, 7, 8, 12, 1.5, 'coal'), box(121, 4, 14, 4, 2, 'yellow'), shape('M137 33l9 9h-12z', 'red'), dot(138, 25, 3, 'lamp'),
        wheel(99, 39, 7, 'cream'), wheel(116, 41, 5, 'cream'), wheel(128, 41, 5, 'cream'))) },
    metro: { label: 'รถไฟฟ้า', w: 156, h: 43, stack: null, lamp: 30, svg: () => svg(156, 43,
      link(48, 32) + link(99, 32) + metroCar(0) + metroCar(51)
      + car('<path class="tr-link" d="M116 8l5-6h8l-4 6"/>', shape('M103 13a5 5 0 0 1 5-5h26q12 0 18 14l2 8a4 4 0 0 1-4 5h-42a5 5 0 0 1-5-5z', 'cream'), shape('M104 25.500h48l1.500 5h-49.500z', 'band'),
        shape('M134 11q8 1 12 11h-12z', 'coal'), box(108, 12, 9, 9, 2, 'glass'), box(121, 12, 9, 9, 2, 'glass'), dot(149, 28, 2.4, 'lamp'), wheel(114, 38, 4, 'grey'), wheel(141, 38, 4, 'grey'))) },
    wood: { label: 'รถไฟไม้', w: 138, h: 46, stack: [119, 4], lamp: 22, svg: () => svg(138, 46,
      link(37, 35) + link(77, 35)
      + car(box(2, 27, 36, 10, 4, 'wood'), box(6, 12, 13, 15, 3, 'green'), box(21, 16, 12, 11, 5, 'red'), wheel(10, 39, 6, 'red'), wheel(30, 39, 6, 'red'))
      + car(box(43, 27, 35, 10, 4, 'wood'), shape('M48 27l9-16 9 16z', 'yellow'), dot(70, 21, 5.5, 'blue'), wheel(51, 39, 6, 'blue'), wheel(70, 39, 6, 'blue'))
      + car(box(84, 27, 48, 10, 4, 'wood'), box(87, 8, 19, 19, 4, 'red'), box(91, 12, 10, 8, 3, 'cream'), box(106, 15, 23, 12, 5, 'yellow'), box(115, 5, 8, 10, 3, 'green'),
        dot(131, 22, 3.5, 'lamp'), wheel(95, 38, 7, 'green'), wheel(121, 38, 7, 'green'))) },
  };
  // the train picked in settings; steam until one is picked
  const kindOf = (settings) => (settings && Object.prototype.hasOwnProperty.call(KINDS, settings.train) ? settings.train : 'steam');

  // track: .rail-track; pct: how far today is. Runs frames only while something moves.
  function drive(track, train, done, stations, kind, pct) {
    const K = KINDS[kind], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cars = [...train.querySelectorAll('.tr-car')], wheels = [...train.querySelectorAll('.tr-wheel')];
    const bed = track.querySelector('.rail-bed');
    let T = 0, sleepers = [], x = 0, v = 0, rolled = 0, hop = 0, hopV = 0, pointer = null, over = false, drag = null, arrive = null, frame = 0, lastPuff = 0, clock = 0;
    const home = () => (T * pct) / 100;

    function lay() {
      T = track.clientWidth;
      bed.replaceChildren();
      sleepers = [];
      for (let at = -K.w; at < T; at += 14) {
        const el = document.createElement('i');
        el.style.left = at + K.w + 'px';
        bed.appendChild(el);
        sleepers.push({ el, at: at + 2, y: 0 });
      }
    }
    function puff() {
      if (!K.stack || calm() || document.hidden) return;
      const p = document.createElement('i');
      p.className = 'rail-puff';
      const s = 7 + Math.random() * 6;
      p.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (x - K.w + K.stack[0] - s / 2) + 'px;top:' + (train.offsetTop + K.stack[1] - s) + 'px';
      track.appendChild(p);
      p.animate([{ opacity: 0.9, transform: 'scale(0.6)' }, { opacity: 0, transform: 'translate(' + (-14 - Math.max(0, v) * 3 - Math.random() * 8) + 'px, -22px) scale(2.1)' }], { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      setTimeout(() => p.remove(), 900);
    }
    function pose(speed) {
      const still = calm();
      train.style.transform = 'translate(' + (x - K.w).toFixed(2) + 'px, ' + hop.toFixed(2) + 'px)';
      done.style.transform = 'scaleX(' + ((x + K.w) / (T + K.w)).toFixed(5) + ')';
      cars.forEach((c, i) => {
        const bob = still ? 0 : Math.sin(rolled * 0.22 + i * 1.3) * Math.min(1.2, speed * 0.5);
        const lean = still ? 0 : Math.max(-3, Math.min(3, -v)) * (1 - i * 0.25);
        c.style.transform = 'translateY(' + bob.toFixed(2) + 'px) rotate(' + lean.toFixed(2) + 'deg)';
      });
      wheels.forEach((w) => { w.style.transform = 'rotate(' + ((rolled / w.dataset.r) * 57.3).toFixed(1) + 'deg)'; });
    }
    // motion advances in ticks of 1/120 s, so it runs at the same pace on a 60 Hz and a 240 Hz screen
    const TICK = 1000 / 120;
    function tick(now, still) {
      const before = x;
      if (arrive) {
        // sets off from the start each time the page opens
        const k = Math.min(1, (now - arrive.t0) / 1400);
        x = home() * (1 - Math.pow(1 - k, 3));
        v = x - before;
        if (k === 1) { arrive = null; v = 0; }
      } else if (drag) {
        x += (Math.max(0, Math.min(T, drag.to)) - x) * (still ? 1 : 0.2);
        v = x - before;
      } else if (still) { x = home(); v = 0; } else {
        v = (v + (home() - x) * 0.002) * 0.96;
        x += v;
        if (Math.abs(v) < 0.03 && Math.abs(home() - x) < 0.4) { x = home(); v = 0; }
      }
      const idle = over && !drag && !arrive && !still && Math.abs(v) < 0.1 ? 0.6 : 0; // wheels turn on the spot while pointed at
      rolled += x - before + idle;
      if (hop || hopV) { hop += hopV; hopV += 0.09; if (hop >= 0) { hop = 0; hopV = 0; } }
      const speed = Math.min(3, Math.abs(v) * 2 + idle * 1.4);
      let waving = false;
      for (const s of sleepers) {
        const near = pointer == null || still ? 0 : Math.max(0, 1 - Math.abs(s.at - pointer) / 46);
        const under = s.at > x - K.w && s.at < x;
        const to = still ? 0 : under ? 2 * Math.min(1, speed) : -9 * near * near;
        if (Math.abs(to - s.y) < 0.05) { if (s.y !== to) { s.y = to; s.dirty = true; } continue; }
        s.y += (to - s.y) * 0.13; s.dirty = true; waving = true;
      }
      return { speed, busy: !!(arrive || drag || v || idle || hop || hopV || waving) };
    }
    function step(now) {
      frame = 0;
      if (!track.isConnected) return;
      const still = calm();
      if (arrive && !arrive.t0) arrive.t0 = now;
      if (!clock || now - clock > 100) clock = now - TICK;
      let r = { speed: 0, busy: true };
      while (now - clock >= TICK) { clock += TICK; r = tick(clock, still); if (!r.busy) break; }
      pose(r.speed);
      for (const s of sleepers) if (s.dirty) { s.dirty = false; s.el.style.transform = 'translateY(' + s.y.toFixed(2) + 'px)'; }
      for (const st of stations) st.el.classList.toggle('is-greeting', !still && r.speed > 0.3 && Math.abs((T * st.pct) / 100 - x) < 14);
      if (r.speed > 0.8 && now - lastPuff > 260 / Math.max(0.7, r.speed * 0.6)) { lastPuff = now; puff(); }
      if (r.busy) wake(); else clock = 0;
    }
    function wake() { if (!frame) frame = requestAnimationFrame(step); }

    const at = (e) => e.clientX - track.getBoundingClientRect().left;
    track.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' && !drag) return; pointer = at(e); if (drag) drag.to = pointer - drag.off; wake(); });
    track.addEventListener('pointerleave', () => { pointer = null; wake(); });
    train.addEventListener('pointerenter', () => {
      over = true;
      if (!calm()) { if (!hop && !arrive) hopV = -1.2; for (let i = 0; i < 3; i++) setTimeout(puff, i * 130); }
      wake();
    });
    train.addEventListener('pointerleave', () => { over = false; wake(); });
    train.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      train.setPointerCapture(e.pointerId);
      arrive = null;
      drag = { off: at(e) - x, to: x };
      train.classList.add('is-held');
      wake();
    });
    const drop = () => { if (!drag) return; drag = null; train.classList.remove('is-held'); wake(); };
    train.addEventListener('pointerup', drop);
    train.addEventListener('pointercancel', drop);
    train.addEventListener('lostpointercapture', drop);

    lay();
    if (calm()) x = home(); else arrive = {};
    pose(0);
    wake();
    new ResizeObserver(() => { if (Math.abs(track.clientWidth - T) < 1) return; lay(); if (!arrive && !drag) { x = home(); v = 0; pose(0); } wake(); }).observe(track);
  }

  return { KINDS, kindOf, drive };
})();
if (typeof module !== 'undefined') module.exports = WDTrain;
