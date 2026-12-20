// يضبط الوضع قبل ظهور الصفحة حتى لا تومض
(function () {
  var t = 'light';
  try { var s = localStorage.getItem('rwd-theme'); if (s === 'dark' || s === 'light' || s === 'blue') t = s; } catch (e) {}
  document.documentElement.setAttribute('data-theme', t);
})();
