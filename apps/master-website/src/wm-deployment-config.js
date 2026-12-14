/*
 * Deployment-owned public bridge configuration.
 *
 * This committed default intentionally contains no endpoint or credential.
 * A production release may replace only these reviewed public values during
 * its build process; without that explicit configuration the resolver in
 * wm-runtime-config.js fails closed.
 */
(function configureWhatsMediDeployment(root) {
  'use strict';

  const config = Object.freeze({
    version: 1,
    pharmacyJoinEnabled: false,
    wacrmOrigin: null,
    allowedWacrmOrigins: Object.freeze([]),
  });

  Object.defineProperty(root, 'WhatsMediDeploymentConfig', {
    value: config,
    writable: false,
    configurable: false,
  });
})(window);
