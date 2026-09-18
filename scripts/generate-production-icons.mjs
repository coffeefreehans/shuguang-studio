import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const ICONS_DIR = path.resolve('public/icons');
if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

// 1. Standard Squircle SVG (for Web App, Favicon, Apple Touch Icon, and In-App components)
const svgSquircle = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <defs>
    <!-- Background Radiant Gradient -->
    <linearGradient id="sgBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ff3b57" />
      <stop offset="45%" stop-color="#ff2442" />
      <stop offset="100%" stop-color="#d60023" />
    </linearGradient>

    <!-- Glass Rim Highlight -->
    <linearGradient id="sgRimGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.38" />
      <stop offset="40%" stop-color="#ffffff" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.0" />
    </linearGradient>

    <!-- Star Primary Facets (Bright Crisp White) -->
    <linearGradient id="sgFacetWhite" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#fff8f9" />
    </linearGradient>

    <!-- Star Shadow Facets (Soft Rose-Pearl Shading for 3D Jewel Depth) -->
    <linearGradient id="sgFacetShade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffd9df" />
      <stop offset="100%" stop-color="#fca9b6" />
    </linearGradient>

    <!-- Master Shadow Filter -->
    <filter id="sgShadow" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="12" stdDeviation="22" flood-color="#720013" flood-opacity="0.38" />
    </filter>
  </defs>

  <!-- Base Squircle -->
  <rect width="512" height="512" rx="118" fill="url(#sgBgGrad)" />
  <!-- Inner Glass Rim -->
  <rect x="5" y="5" width="502" height="502" rx="114" fill="none" stroke="url(#sgRimGrad)" stroke-width="5" />

  <!-- Master Radiance Star ✦ ("光" - AI Creative Spark) -->
  <g filter="url(#sgShadow)">
    <!-- Top-Left Facet -->
    <path d="M 256 76 C 256 176, 186 256, 86 256 L 256 256 Z" fill="url(#sgFacetWhite)" />
    <!-- Bottom-Right Facet -->
    <path d="M 256 436 C 256 336, 326 256, 426 256 L 256 256 Z" fill="url(#sgFacetWhite)" />
    <!-- Top-Right Facet -->
    <path d="M 256 76 C 256 176, 326 256, 426 256 L 256 256 Z" fill="url(#sgFacetShade)" />
    <!-- Bottom-Left Facet -->
    <path d="M 256 436 C 256 336, 186 256, 86 256 L 256 256 Z" fill="url(#sgFacetShade)" />
  </g>

  <!-- Companion Sparkle (Top Right ✧) -->
  <g transform="translate(382, 102)">
    <path d="M 0 -38 C 0 -14, 14 0, 38 0 C 14 0, 0 14, 0 38 C 0 14, -14 0, -38 0 C -14 0, 0 -14, 0 -38 Z" fill="#ffffff" opacity="0.95" />
  </g>

  <!-- Micro Accent Spark (Bottom Left) -->
  <g transform="translate(122, 386)">
    <path d="M 0 -22 C 0 -8, 8 0, 22 0 C 8 0, 0 8, 0 22 C 0 8, -8 0, -22 0 C -8 0, 0 -8, 0 -22 Z" fill="#ffffff" opacity="0.82" />
  </g>
</svg>`;

// 2. Maskable Icon SVG (Full bleed background, core artwork within central 75% safe area)
const svgMaskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <defs>
    <linearGradient id="sgBgGradM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ff3b57" />
      <stop offset="45%" stop-color="#ff2442" />
      <stop offset="100%" stop-color="#d60023" />
    </linearGradient>
    <linearGradient id="sgFacetWhiteM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#fff8f9" />
    </linearGradient>
    <linearGradient id="sgFacetShadeM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffd9df" />
      <stop offset="100%" stop-color="#fca9b6" />
    </linearGradient>
    <filter id="sgShadowM" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="10" stdDeviation="18" flood-color="#720013" flood-opacity="0.38" />
    </filter>
  </defs>

  <!-- Full Bleed Square Background (Android Safe) -->
  <rect width="512" height="512" fill="url(#sgBgGradM)" />

  <!-- Scaled Core Artwork inside 76% Safe Zone -->
  <g transform="translate(256 256) scale(0.76) translate(-256 -256)">
    <!-- Master Radiance Star ✦ -->
    <g filter="url(#sgShadowM)">
      <path d="M 256 76 C 256 176, 186 256, 86 256 L 256 256 Z" fill="url(#sgFacetWhiteM)" />
      <path d="M 256 436 C 256 336, 326 256, 426 256 L 256 256 Z" fill="url(#sgFacetWhiteM)" />
      <path d="M 256 76 C 256 176, 326 256, 426 256 L 256 256 Z" fill="url(#sgFacetShadeM)" />
      <path d="M 256 436 C 256 336, 186 256, 86 256 L 256 256 Z" fill="url(#sgFacetShadeM)" />
    </g>

    <!-- Companion Sparkle -->
    <g transform="translate(382, 102)">
      <path d="M 0 -38 C 0 -14, 14 0, 38 0 C 14 0, 0 14, 0 38 C 0 14, -14 0, -38 0 C -14 0, 0 -14, 0 -38 Z" fill="#ffffff" opacity="0.95" />
    </g>

    <!-- Micro Accent Spark -->
    <g transform="translate(122, 386)">
      <path d="M 0 -22 C 0 -8, 8 0, 22 0 C 8 0, 0 8, 0 22 C 0 8, -8 0, -22 0 C -8 0, 0 -8, 0 -22 Z" fill="#ffffff" opacity="0.82" />
    </g>
  </g>
</svg>`;

// Save master SVG files
fs.writeFileSync(path.join(ICONS_DIR, 'logo.svg'), svgSquircle, 'utf8');
fs.writeFileSync(path.join(ICONS_DIR, 'icon-maskable.svg'), svgMaskable, 'utf8');
console.log('Saved logo.svg and icon-maskable.svg');

async function renderAll() {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage();

  // 1. icon-192.png (Squircle transparent)
  await page.setViewportSize({ width: 192, height: 192 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;overflow:hidden;background:transparent;">${svgSquircle}</body></html>`);
  await page.screenshot({ path: path.join(ICONS_DIR, 'icon-192.png'), omitBackground: true });
  console.log('Rendered icon-192.png');

  // 2. icon-512.png (Squircle transparent)
  await page.setViewportSize({ width: 512, height: 512 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;overflow:hidden;background:transparent;">${svgSquircle}</body></html>`);
  await page.screenshot({ path: path.join(ICONS_DIR, 'icon-512.png'), omitBackground: true });
  console.log('Rendered icon-512.png');

  // 3. apple-touch-icon.png (180x180, iOS handles rounding itself, but squircle PNG is standard)
  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;overflow:hidden;background:transparent;">${svgSquircle}</body></html>`);
  await page.screenshot({ path: path.join(ICONS_DIR, 'apple-touch-icon.png'), omitBackground: true });
  console.log('Rendered apple-touch-icon.png');

  // 4. icon-maskable-512.png (Android PWA Maskable, Full bleed)
  await page.setViewportSize({ width: 512, height: 512 });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;overflow:hidden;background:#ff2442;">${svgMaskable}</body></html>`);
  await page.screenshot({ path: path.join(ICONS_DIR, 'icon-maskable-512.png') });
  console.log('Rendered icon-maskable-512.png');

  await browser.close();
  console.log('All production icons generated successfully!');
}

renderAll().catch(err => {
  console.error(err);
  process.exit(1);
});
