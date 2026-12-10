// WDDayNight — a day / night switch: the sky turns from blue to navy, the sun spins away and becomes the moon,
// clouds drift off and stars come out. Plain DOM, no dependencies, so the demo page can use it as is.
// Icons are lucide (ISC licence), inlined so the page works offline.
const WDDayNight = (() => {
  const svg = (paths, cls) => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>';
  const MOON = '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';
  const STAR = '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>';
  const CLOUD = '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>';

  // create({ dark, label, onChange }) → <button role="switch">
  function create(opts = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dn';
    btn.setAttribute('role', 'switch');
    btn.setAttribute('aria-label', opts.label || 'โหมดกลางคืน');
    btn.innerHTML =
      '<span class="dn-sky" aria-hidden="true">' +
        '<span class="dn-night"></span>' +
        '<span class="dn-stars">' + [1, 2, 3, 4].map((i) => svg(STAR, 'dn-star dn-star-' + i)).join('') + '</span>' +
        '<span class="dn-clouds">' + svg(CLOUD, 'dn-cloud dn-cloud-1') + svg(CLOUD, 'dn-cloud dn-cloud-2') + '</span>' +
      '</span>' +
      '<span class="dn-knob" aria-hidden="true">' + svg(SUN, 'dn-sun') + svg(MOON, 'dn-moon') + '</span>';
    const set = (dark) => btn.setAttribute('aria-checked', dark ? 'true' : 'false');
    set(!!opts.dark);
    btn.addEventListener('click', () => {
      const dark = btn.getAttribute('aria-checked') !== 'true';
      set(dark);
      btn.classList.remove('is-switching'); void btn.offsetWidth; btn.classList.add('is-switching');
      if (opts.onChange) opts.onChange(dark);
    });
    btn.setDark = set;
    return btn;
  }
  return { create };
})();
