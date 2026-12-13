/* Only a reviewed deployment configuration may enable the permanent link.
 * No query parameter, browser storage or legacy WACRM origin is used.
 */
(function(root) {
  'use strict';
  const config = root.WhatsMediDeploymentConfig;
  if (config?.pharmacyJoinEnabled !== true) return;
  const entry = root.document.getElementById('wpn-web-entry');
  const link = root.document.getElementById('wpn-web-link');
  const status = root.document.getElementById('wpn-registration-status');
  if (!entry || !link || !status) return;
  link.setAttribute('href', 'https://pharmacy.whatsmedi.com/join');
  entry.hidden = false;
  status.textContent = 'Continue to secure registration. Verification and activation are separate.';
})(window);
