/* The build, as the rail shows it under the avatar (version · commit · built). */
/* global __APP_VERSION__, __APP_COMMIT__, __APP_BUILT__ */
const v = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const c = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
const b = typeof __APP_BUILT__ !== 'undefined' ? __APP_BUILT__ : '';
export const versionLabel = () => `v${v}`;
export const versionLong = () => [`v${v}`, c, b && new Date(b).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })].filter(Boolean).join(' · ');
