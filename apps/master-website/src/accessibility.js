(function () {
  'use strict';
  function repair() {
    document.querySelectorAll('main .fn-flow,main .flow-scroll').forEach(function (region) {
      if (region.scrollWidth <= region.clientWidth + 1) return;
      region.tabIndex = 0;
      region.setAttribute('role', 'region');
      var section = region.closest('section'), heading = section && section.querySelector('h2');
      region.setAttribute('aria-label', heading ? heading.textContent : 'Scrollable process steps');
    });
  }
  repair();
  addEventListener('resize', repair);
})();
