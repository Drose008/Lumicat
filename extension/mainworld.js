(() => {
  const open = window.open;
  window.open = function (...a) {
    const on = document.documentElement.dataset.crBlock !== "0";
    if (!on || (navigator.userActivation && navigator.userActivation.isActive)) return open.apply(this, a);
    return null;
  };
})();
