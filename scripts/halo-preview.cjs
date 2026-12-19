const { isIPv4 } = require("node:net");
const { writeFileSync } = require("node:fs");
const path = require("node:path");
const qr = require(require.resolve("qrcode", { paths: [path.resolve(__dirname, "../frontend")] }));
const targets = require("../halo-apps.json");

async function preview(ip, destination) {
  if (!isIPv4(ip) || !destination) throw Error("Usage: node scripts/halo-preview.cjs <LAN IPv4> <output.html>");
  const cards = await Promise.all(Object.values(targets).map(async app => {
    const url = `exp://${ip}:${app.expoPort}`;
    const code = await qr.toDataURL(url, { margin: 4, width: 416 });
    return `<article><h2>${app.name}</h2><a href="${url}"><img width="208" height="208" alt="Expo Go QR for ${app.name}" src="${code}"><br>${url}</a>
    <p><a class="web" href="http://localhost:${app.webPort}" target="_blank" rel="noopener">Open web app ↗</a></p></article>`;
  }));
  writeFileSync(destination, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Halo local previews</title><style>
  body{font:16px system-ui;text-align:center;background:#202120;color:#faf8f0;margin:6vh 2vw}
  h1{font:44px Georgia;color:#efd794;margin-bottom:12px}
  main{display:flex;flex-wrap:wrap;justify-content:center;gap:20px;margin-top:36px}
  article{background:white;border-radius:20px;padding:20px 28px;color:#202120}h2{font-size:20px}
  a{color:#324e45;font-size:14px}.web{display:block;padding:14px 24px;background:#20352d;border-radius:10px;color:white;text-decoration:none}
  </style><h1>Halo previews</h1><p>Connect your phone to the same Wi-Fi as this Mac. Scan a code with Expo Go or your iPhone camera.</p>
  <main>${cards.join("")}</main></html>`);
}
preview(...process.argv.slice(2));
