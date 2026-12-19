'use strict';
// خلفية النجوم الصاعدة (للزينة فقط)
(() => {
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
  const box = document.createElement('div'); box.className = 'bgstars'; box.setAttribute('aria-hidden', 'true');
  const n = innerWidth >= 900 ? 40 : 20, sizes = [8, 10, 12, 14, 18], R = Math.random;
  const star = '<svg viewBox="0 0 20 20"><path d="M10 1 L12.5 7.5 L19 10 L12.5 12.5 L10 19 L7.5 12.5 L1 10 L7.5 7.5 Z"/></svg>';
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'); s.innerHTML = star;
    s.style.left = (1 + R() * 97).toFixed(1) + '%';
    s.style.width = sizes[Math.floor(R() * sizes.length)] + 'px';
    const d = 16 + R() * 14, t = 2 + R() * 2;
    s.style.animationDuration = d.toFixed(1) + 's,' + t.toFixed(1) + 's';
    s.style.animationDelay = '-' + (R() * d).toFixed(1) + 's,-' + (R() * t).toFixed(1) + 's';
    box.appendChild(s);
  }
  document.body.prepend(box);
})();
