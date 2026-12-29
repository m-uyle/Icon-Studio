/**
 * @typedef {Object} SampleIcon
 * @property {string} name - Virtual filename for the sample SVG
 * @property {string} raw - Valid SVG markup string
 */

/**
 * Classic UI trio — each serves a distinct showcase purpose:
 * 1. `home-diff-shift.svg` — upright house with subpixel translate & curved door for Diff, Precision & Test QA.
 * 2. `user-cleanup-junk.svg` — heavy editor metadata, empty groups & duplicate defs for Optimize metrics.
 * 3. `mail_White_Final_v2.svg` — dirty filename for Rename + white stroke for Auto Smart BG & Sizes.
 * @type {readonly SampleIcon[]}
 */
export const SAMPLE_ICONS = Object.freeze([
  Object.freeze({
    name: "home-diff-shift.svg",
    raw: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24.0000 24.0000" width="24px" height="24px" fill="none" stroke="#18181b" stroke-width="1.96" stroke-linecap="round" stroke-linejoin="round">
  <!-- Upright Home with subpixel translate + fractional curved door for Diff & Precision 0-2 -->
  <g id="home-shift" transform="translate(0.48, -0.36)">
    <path d="M 3.0142 10.4816 L 11.4918 3.2415 C 11.7912 2.9862 12.2284 2.9862 12.5278 3.2415 L 20.9858 10.4816 V 19.6248 C 20.9858 20.3842 20.3712 20.9988 19.6118 20.9988 H 4.3882 C 3.6288 20.9988 3.0142 20.3842 3.0142 19.6248 Z" />
    <path d="M 9.1842 20.9988 V 14.3248 C 9.1842 12.7618 10.4486 11.5184 12.0014 11.5184 C 13.5542 11.5184 14.8186 12.7618 14.8186 14.3248 V 20.9988" />
  </g>
</svg>`,
  }),
  Object.freeze({
    name: "user-cleanup-junk.svg",
    raw: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 24.0000 24.0000" width="24px" height="24px" fill="none" stroke="currentColor" stroke-width="2.0000" stroke-linecap="round" stroke-linejoin="round" stroke-miterlimit="4" stroke-dasharray="none" inkscape:version="1.3.2" sodipodi:docname="user-dirty.svg">
  <!-- Classic User exported with Figma / Inkscape metadata, empty groups & duplicate unused defs -->
  <metadata id="meta-user-01">Generated for Icon Studio Optimize demo</metadata>
  <defs>
    <linearGradient id="Gradient_Primary_Final_v1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="1" />
      <stop offset="100%" stop-color="#8b5cf6" stop-opacity="1" />
    </linearGradient>
    <linearGradient id="Gradient_Primary_Copy_Unused_v2" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="1" />
      <stop offset="100%" stop-color="#8b5cf6" stop-opacity="1" />
    </linearGradient>
    <clipPath id="Unused_ClipPath_Layer">
      <rect width="24" height="24" fill="#ffffff" />
    </clipPath>
  </defs>
  <g id="layer-user-outer" data-name="User Icon">
    <g id="empty-user-group"></g>
    <g id="layer-user-inner" opacity="1">
      <circle cx="12.0000" cy="8.0000" r="4.0000" fill="none" stroke-opacity="1" />
      <path d="M 4.0000 20.0000 c 0.0000 -4.0000 3.6000 -6.0000 8.0000 -6.0000 s 8.0000 2.0000 8.0000 6.0000 z" fill="none" stroke-opacity="1" />
    </g>
    <g id="hidden-guide" display="none">
      <rect x="2" y="2" width="20" height="20" stroke="#ff00ff" fill="none" />
    </g>
  </g>
</svg>`,
  }),
  Object.freeze({
    name: "mail_White_Final_v2.svg",
    raw: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#FFFFFF" stroke-width="2.00" stroke-linecap="round" stroke-linejoin="round">
  <!-- Classic Mail with dirty filename for Rename + white stroke to showcase Auto Smart BG -->
  <rect x="3" y="5" width="18" height="14" rx="2" />
  <path d="M 3.5 6 l 8.5 7 l 8.5 -7" />
</svg>`,
  }),
]);
