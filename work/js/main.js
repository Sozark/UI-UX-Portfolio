document.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement;
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const load = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  /* mobile menu */
  const toggle = document.querySelector('.nav__toggle');
  const mobile = document.querySelector('.nav__mobile');
  if (toggle && mobile) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () =>
      toggle.setAttribute('aria-expanded', mobile.classList.toggle('open')));
  }

  /* theme */
  const themeButtons = document.querySelectorAll('[data-theme-toggle]');
  const currentTheme = () => root.getAttribute('data-theme') ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const labelTheme = () => themeButtons.forEach((b) => {
    const dark = currentTheme() === 'dark';
    b.setAttribute('aria-pressed', dark);
    b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  });
  labelTheme();
  themeButtons.forEach((b) => b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    store('theme', next);
    labelTheme();
    drawSpecs();
  }));

  /* text size: added on every page, no markup needed */
  const actions = document.querySelector('.nav__actions');
  let size = Number(load('size')) || 0;
  if (actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'text-size';
    const apply = () => {
      root.setAttribute('data-size', size);
      btn.textContent = ['A', 'A+', 'A++'][size] || 'A';
      btn.setAttribute('aria-label', `Text size ${size + 1} of 3. Change text size`);
    };
    btn.addEventListener('click', () => { size = (size + 1) % 3; store('size', size); apply(); drawSpecs(); });
    actions.prepend(btn);
    apply();
  }

  /* design notes: measures the live page, nothing is hard-coded */
  const inspect = document.querySelector('[data-inspect]');
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = (c) => rgb(c).slice(0, 3)
    .map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (el) => {
    for (; el; el = el.parentElement) {
      const c = getComputedStyle(el).backgroundColor;
      if (rgb(c)[3] !== 0) return c;
    }
    return 'rgb(255,255,255)';
  };
  function drawSpecs() {
    document.querySelectorAll('.spec').forEach((s) => s.remove());
    if (!document.body.classList.contains('inspect')) return;
    document.querySelectorAll('[data-spec]').forEach((el) => {
      const cs = getComputedStyle(el);
      const [hi, lo] = [lum(cs.color), lum(background(el))].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      const r = el.getBoundingClientRect();
      const tag = document.createElement('span');
      tag.className = 'spec';
      tag.setAttribute('aria-hidden', 'true');
      tag.textContent = [
        cs.fontFamily.split(',')[0].replace(/["']/g, ''),
        `${Math.round(parseFloat(cs.fontSize))}px`,
        `${ratio.toFixed(1)}:1 ${ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'check'}`,
        el.matches('a,button') ? `${Math.round(r.height)}px target` : ''
      ].filter(Boolean).join(' / ');
      document.body.append(tag);
      tag.style.left = `${Math.max(8, Math.min(r.left, innerWidth - tag.offsetWidth - 8)) + scrollX}px`;
      tag.style.top = `${r.top + scrollY - 26}px`;
    });
  }
  if (inspect) {
    inspect.addEventListener('click', () => {
      const on = document.body.classList.toggle('inspect');
      inspect.setAttribute('aria-pressed', on);
      drawSpecs();
    });
    addEventListener('resize', drawSpecs);
    document.fonts.ready.then(drawSpecs);
  }
});
