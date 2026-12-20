// Regenerate the launcher and transparent splash marks from the same vector paths.
const sharp = require("sharp");
const path = require("node:path");
const targets = {
  customer: ["#252525", '<path d="M340 712V312 M340 535C340 368 637 351 637 535V712"/><path d="M688 255V367M632 311H744" stroke-width="30"/>'],
  salon: ["#173e34", '<path d="M302 491V710H722V491M447 710V568H577V710"/><path d="M268 434L323 296H701L756 434a61 61 0 0 1-122 0 61 61 0 0 1-122 0 61 61 0 0 1-122 0 61 61 0 0 1-122 0Z"/><path d="M390 434L417 296M512 434V296M634 434L607 296" stroke-width="22"/>'],
  platform: ["#16243c", '<path d="M512 244Q622 312 723 320V484Q723 681 512 775Q301 681 301 484V320Q402 312 512 244Z"/><path d="M414 498L485 569L616 422"/>'],
};
async function draw(id, [bg, shape]) {
  const mark = `<g fill="none" stroke="#efcf86" stroke-width="42" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`;
  for (const layer of ["icon", "mark"]) {
    const solid = layer === "icon";
    const svg = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
      ${solid ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}
      <g transform="translate(512 512) scale(${solid ? 1.15 : 1}) translate(-512 -512)">${mark}</g>
    </svg>`;
    const png = sharp(Buffer.from(svg));
    if (solid) png.removeAlpha();
    await png.png().toFile(path.join(__dirname, "../mobile/assets", id + "-" + layer + ".png"));
  }
}
Promise.all(Object.entries(targets).map(([id, spec]) => draw(id, spec))).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
