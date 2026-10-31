/* Query selects trusted static content only; no user-supplied HTML or redirect. */
(function () {
  'use strict';
  var selected = new URLSearchParams(window.location.search).get('solution');
  if (!selected) return;
  var panels = Array.from(document.querySelectorAll('[data-solution]'));
  var match = panels.find(function (panel) { return panel.dataset.solution === selected; });
  var status = document.getElementById('solution-selection-status');
  if (!match) {
    status.hidden = false;
    status.textContent = 'That solution was not found. Choose one of the available solutions below.';
    return;
  }
  panels.forEach(function (panel) { panel.hidden = panel !== match; });
  document.getElementById('solution-title').textContent = match.dataset.title;
  document.title = match.dataset.title + ' | WhatsMedi™';
  document.querySelectorAll('.wm-solution-switcher a').forEach(function (anchor) {
    if (new URL(anchor.href).searchParams.get('solution') === selected) anchor.setAttribute('aria-current', 'page');
  });
})();
