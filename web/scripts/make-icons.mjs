// Generates PWA icons and iOS splash screens from one SVG logo.  Run: npm run icons
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/splash", { recursive: true });

// Same mark as the header logo (32x32 box): ring, wave, sun.
const logo = (box, x, y) => {
  const s = box / 32;
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round">
    <circle cx="16" cy="16" r="15"/>
    <path d="M1 20c5-4 9-4 15 0s10 4 15 0"/>
    <circle cx="22" cy="10" r="3.2" fill="#ffe9a8" stroke="none"/>
  </g>`;
};
const svg = (w, h, box) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1c5de0"/><stop offset="1" stop-color="#09183a"/>
  </linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  ${logo(box, (w - box) / 2, (h - box) / 2)}
</svg>`;

const png = (w, h, box, file) => sharp(Buffer.from(svg(w, h, box))).png().toFile(file);

await png(192, 192, 192 * 0.62, "public/icons/icon-192.png");
await png(512, 512, 512 * 0.62, "public/icons/icon-512.png");
await png(512, 512, 512 * 0.46, "public/icons/icon-maskable-512.png"); // inside the 80% safe zone
await png(180, 180, 180 * 0.62, "public/icons/apple-touch-icon.png");

// iOS launch screens (pixels). Keep in sync with STARTUP in src/app/layout.tsx.
const SPLASH = [
  [1320, 2868], [1206, 2622], [1290, 2796], [1179, 2556], [1284, 2778],
  [1170, 2532], [1242, 2688], [1125, 2436], [828, 1792], [750, 1334],
];
for (const [w, h] of SPLASH) await png(w, h, Math.min(w, h) * 0.26, `public/splash/splash-${w}x${h}.png`);
console.log("icons + splash screens written to public/");
