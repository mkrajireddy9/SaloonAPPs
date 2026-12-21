import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
const chrome = spawn(
  process.env.CHROME_BIN ||
    (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome"),
  [
    "--headless",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost",
    "--no-first-run",
    "--disable-gpu",
    "--disable-background-networking",
    "--remote-debugging-pipe",
    "--user-data-dir=" +
      fs.mkdtempSync(path.join(os.tmpdir(), "halo-ui-check-")),
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);
let buffer = "",
  id = 0,
  sessionId;
const pending = new Map();
chrome.stdio[4].setEncoding("utf8").on("data", (chunk) => {
  const items = (buffer + chunk).split("\0");
  buffer = items.pop();
  for (const item of items) {
    const msg = JSON.parse(item);
    pending.get(msg.id)?.(msg.result);
    if (msg.method === "Runtime.exceptionThrown")
      console.log(
        msg.params.exceptionDetails.exception?.description.slice(0, 180),
      );
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    pending.set(++id, resolve);
    chrome.stdio[3].write(
      JSON.stringify({ method, id, params, sessionId }) + "\0",
    );
  });
const get = async (expression) =>
  (
    await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
  )?.result?.value;
const until = async (expr) => {
  for (let i = 0; i < 300; i++) {
    if (await get(expr)) return;
    await wait(240);
  }
  throw Error(
    "Timeout " +
      expr +
      " " +
      (await get("document.body.innerText.slice(0,240)")),
  );
};
const origin = process.env.PREVIEW_URL || "http://localhost:5183";
const out = process.env.SCREENSHOTS || os.tmpdir();
async function check(code, label) {
  const ok = await get(code);
  if (!ok) throw Error(label + " failed");
  console.log("OK", label);
}
const capture = async (name, extra = {}) =>
  fs.writeFileSync(
    path.join(out, "halo-" + name + ".png"),
    Buffer.from(
      (await send("Page.captureScreenshot", { format: "png", ...extra })).data,
      "base64",
    ),
  );
try {
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  sessionId = (await send("Target.attachToTarget", { targetId, flatten: true }))
    .sessionId;
  await send("Runtime.enable");
  await send("Page.enable");
  const viewport = async (width, height) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 600,
    });
  await viewport(1440, 900);
  await send("Page.navigate", { url: origin });
  await until(
    "document.querySelector('.hero h1') && document.querySelector('#pricing')",
  );
  await wait(1800);
  await get(
    "Promise.all([...document.querySelectorAll('.hero img')].map(i=>i.decode()))",
  );
  await get(
    "Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished))",
  );
  await capture("desktop");
  const jump = async (pos) => {
    await get("window.scrollTo({top:" + pos + ",behavior:'instant'})");
    await wait(400);
  };
  const travel = await get(
    "document.querySelector('.hero').offsetHeight-document.querySelector('.heroFrame').offsetHeight",
  );
  await check(
    "getComputedStyle(document.querySelector('.hero .art')).opacity==='0'",
    "portrait opening",
  );
  await jump(travel * 0.5);
  await check(
    "Math.abs(Number(getComputedStyle(document.querySelector('.hero .art')).opacity)-.5)<.1",
    "scrolling blends the product into view",
  );
  await jump(travel);
  await check(
    "getComputedStyle(document.querySelector('.hero .art')).opacity==='1' && document.querySelector('.heroFrame').getBoundingClientRect().top===0",
    "pinned product composition",
  );
  await capture("product");
  for (let i = 0; i < 4; i++) {
    await jump(
      "document.querySelectorAll('.steps li')[" +
        i +
        "].getBoundingClientRect().top + scrollY - innerHeight*.4",
    );
    await check(
      "document.querySelector('.walkthrough').dataset.step==='" + i + "'",
      "walkthrough step " + i,
    );
    if (i === 1) {
      await wait(350);
      await capture("steps");
    }
  }
  await jump(0);
  await check(
    "getComputedStyle(document.querySelector('.hero .art')).opacity==='0'",
    "reverse scroll",
  );
  await viewport(390, 844);
  await jump(0);
  await capture("phone-opening");
  await jump(
    "document.querySelector('.hero .art').getBoundingClientRect().top + scrollY - innerHeight*.8",
  );
  await check(
    "Number(getComputedStyle(document.querySelector('.hero .art')).getPropertyValue('--enter'))<.98",
    "phone product motion",
  );
  await jump(0);
  await viewport(1440, 900);
  await wait(300);
  await get(
    "document.querySelectorAll('img').forEach(img=>img.loading='eager')",
  );
  await get("Promise.all([...document.images].map(i=>i.decode()))");
  await check(
    "[...document.images].every(img=>img.naturalWidth>0)",
    "product photos and illustrations",
  );
  await capture("full", {
    captureBeyondViewport: true,
    clip: {
      x: 0,
      y: 0,
      width: 1440,
      height: await get("document.documentElement.scrollHeight"),
      scale: 0.6,
    },
  });
  await check(
    "[...document.querySelectorAll('a[href^=\"#\"]')].every(a=>document.getElementById(a.hash.slice(1)))",
    "section links",
  );
  await check(
    "document.querySelectorAll('h1').length===1 && document.title.includes('Halo')",
    "title and h1",
  );
  const links = await get(
    "[...new Set([...document.links].map(a=>a.href).filter(h=>!h.startsWith(location.origin+'/#')))]",
  );
  for (const href of links) {
    const url = new URL(href);
    if (!["localhost", "127.0.0.1"].includes(url.hostname))
      throw Error("Use local app URLs for browser testing");
    const r = await fetch(url);
    if (!r.ok) throw Error(href + " HTTP " + r.status);
    console.log("OK", href);
  }
  await check(
    "document.querySelectorAll('.plans article').length>0",
    "published plans",
  );
  const monthly = await get("document.querySelector('.price').innerText");
  await get(
    "document.querySelector('#pricing .switch button:last-child').click()",
  );
  await until("document.querySelector('.price').innerText.includes('/ year')");
  await check(
    "document.querySelector('.price').innerText!==" + JSON.stringify(monthly),
    "yearly price transition",
  );
  await get(
    "document.querySelector('#pricing .switch button').click();document.querySelector('summary').click()",
  );
  await until(
    "document.querySelector('.price').innerText.includes('/ month') && document.querySelector('details').open",
  );
  const n = await get("document.querySelectorAll('[role=tab]').length");
  for (let i = 0; i < n; i++) {
    await get("document.querySelectorAll('[role=tab]')[" + i + "].click()");
    await until(
      "document.querySelector('#preview').getAttribute('aria-labelledby')==='tab" +
        i +
        "'",
    );
    console.log("OK tab", i);
  }
  if (n === 4) {
    await get("document.querySelector('#ai-studio button:last-child').click()");
    await until(
      "document.querySelector('#ai-studio img').src.includes('gloss')",
    );
  }
  await get("document.querySelector('#tab0').focus()");
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowRight",
    code: "ArrowRight",
  });
  await until(
    "document.activeElement.id==='tab1' && document.querySelector('#tab1').ariaSelected==='true'",
  );
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await get("window.scrollTo(0,0)");
  await wait(250);
  await check(
    "getComputedStyle(document.querySelector('.handset')).animationName==='none' && getComputedStyle(document.documentElement).scrollBehavior==='auto'",
    "reduced motion",
  );
  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [412, 915],
    [320, 650],
    [390, 844],
  ]) {
    await viewport(w, h);
    await wait(280);
    await check(
      "document.documentElement.scrollWidth<=innerWidth",
      "no page overflow " + w,
    );
  }
  await get("window.scrollTo({top:0,behavior:'instant'})");
  await wait(400);
  await check("scrollY===0", "mobile hero starts at top");
  await capture("mobile");
  await check(
    "getComputedStyle(document.querySelector('.objects')).transformStyle==='flat' && document.querySelector('.screen img').naturalWidth>0",
    "mobile fallback",
  );
  await get("document.querySelector('.menu').click()");
  await until("document.querySelector('.menu').ariaExpanded==='true'");
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
  });
  await until(
    "document.activeElement===document.querySelector('.menu') && document.querySelector('.menu').ariaExpanded==='false'",
  );
  await get("document.querySelector('.menu').click()");
  await wait(150);
  await get("document.querySelector('nav a[href=\"#pricing\"]').click()");
  await until(
    "location.hash==='#pricing' && document.querySelector('.menu').ariaExpanded==='false'",
  );
  await wait(450);
  await capture("pricing");
  console.log("OK mobile navigation, keyboard, pricing");
  const targets = await get(`[
    document.querySelector(".intro .btn").href,
    document.querySelector("footer a[href*='#demo']").href,
    document.querySelector(".login").href
  ]`);
  for (const [index, selector] of [
    "input[placeholder*='salon name' i]",
    "form#demo",
    ".login-form",
  ].entries()) {
    const href = targets[index];
    await send("Page.navigate", { url: href });
    await until("!!document.querySelector(" + JSON.stringify(selector) + ")");
    console.log("OK linked screen", href);
  }
} finally {
  chrome.kill();
}
