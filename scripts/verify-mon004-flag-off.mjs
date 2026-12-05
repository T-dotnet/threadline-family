import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

const root = resolve(import.meta.dirname, "..");
const credentialPath = process.env.MON004_QA_CREDENTIAL_PATH;
const familyCredentialPath = process.env.MON004_EVALUATION_CREDENTIAL_PATH;
if (!credentialPath || !familyCredentialPath) throw new Error("Flag-off credential paths are required.");
const qa = JSON.parse(await readFile(credentialPath, "utf8"));
const evaluation = JSON.parse(await readFile(familyCredentialPath, "utf8"));
const clinician = qa.accounts.find((item) => item.email === "qa.mon004.zero@threadline.com.au");
const family = evaluation.accounts.find((item) => item.email === "owner.mon004+threadline-family@threadline.com.au");
if (!clinician?.password || !family?.password) throw new Error("Flag-off synthetic credentials are unavailable.");

const previewPort = 4174;
const debugPort = 9970 + Math.floor(Math.random() * 20);
const profile = await mkdtemp(join(tmpdir(), "threadline-mon004-flag-off-"));
const output = resolve(root, "output/mon004/flag-off-browser.json");
const screenshotDir = resolve(root, "docs/screenshots/mon004-flag-off-regression");
await mkdir(screenshotDir, { recursive: true });
const server = spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", "pnpm.cmd", "exec", "vite", "preview", "--host", "127.0.0.1", "--port", String(previewPort), "--strictPort"], { cwd: root, stdio: "ignore" });
const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const delay = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
const results = [];
try {
  await waitFor(`http://127.0.0.1:${previewPort}`);
  await waitFor(`http://127.0.0.1:${debugPort}/json/version`);
  results.push(await verify(clinician, "clinician", "What needs your attention", "Good morning"));
  results.push(await verify(family, "family", "Care team connected", "Hello"));
  const record = {
    schema: "threadline.monitor.mon004.flag-off-browser/1.0",
    generatedAt: new Date().toISOString(),
    source: "local production build with VITE_THREAD_CHAPTERS=false",
    hostedDataSource: "isolated synthetic Supabase project",
    communicationSent: false,
    humanUsabilityClaim: false,
    results,
    passed: results.every((item) => item.passed),
  };
  await writeFile(output, `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify({ passed: record.passed, cases: results.length }));
  if (!record.passed) process.exitCode = 1;
} finally {
  server.kill();
  chrome.kill();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
}

async function verify(account, role, expected, forbidden) {
  const tab = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(`http://127.0.0.1:${previewPort}`)}`, { method: "PUT" }).then((response) => response.json());
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => { socket.addEventListener("open", resolveOpen, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => { const message = JSON.parse(String(event.data)); if (message.id && pending.has(message.id)) { const task = pending.get(message.id); pending.delete(message.id); message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result); } });
  const send = (method, params = {}) => new Promise((resolveSend, reject) => { const next = ++id; pending.set(next, { resolve: resolveSend, reject }); socket.send(JSON.stringify({ id: next, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Network.clearBrowserCookies");
  await send("Storage.clearDataForOrigin", { origin: `http://127.0.0.1:${previewPort}`, storageTypes: "all" });
  await send("Page.navigate", { url: `http://127.0.0.1:${previewPort}` }); await delay(900);
  await evaluate(`(()=>{const email=document.querySelector('input[type=email]'),password=document.querySelector('input[type=password]'),setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(email,${JSON.stringify(account.email)});email.dispatchEvent(new Event('input',{bubbles:true}));setter.call(password,${JSON.stringify(account.password)});password.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('form').requestSubmit();return true})()`);
  await waitText(evaluate, [expected, "Review the current demonstration terms"]);
  let body = await evaluate("document.body.innerText");
  if (body.includes("Review the current demonstration terms")) {
    await evaluate("(()=>{for(const item of document.querySelectorAll('input[type=checkbox]'))if(!item.checked)item.click();[...document.querySelectorAll('button')].find(item=>item.textContent.includes('Accept and continue'))?.click();return true})()");
    await waitText(evaluate, [expected]);
    body = await evaluate("document.body.innerText");
  }
  const metrics = await evaluate("(()=>({overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,title:document.title}))()");
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const bytes = Buffer.from(shot.data, "base64");
  const file = resolve(screenshotDir, `${role}-flag-off.png`);
  await writeFile(file, bytes);
  await send("Page.close"); socket.close();
  return { role, expected, forbidden, expectedPresent: body.includes(expected), redesignedGreetingAbsent: !body.includes(forbidden), horizontalOverflow: metrics.overflow, screenshot: file.replace(`${root}\\`, "").replaceAll("\\", "/"), sha256: createHash("sha256").update(bytes).digest("hex"), passed: body.includes(expected) && !body.includes(forbidden) && !metrics.overflow };
}

async function waitText(evaluate, choices) { let body = ""; for (let attempt = 0; attempt < 100; attempt += 1) { body = await evaluate("document.body.innerText"); if (choices.some((item) => body.includes(item))) return; await delay(200); } throw new Error(`Expected text not found: ${choices.join(", ")}. Page: ${body.slice(0, 1200)}`); }
async function waitFor(url) { for (let attempt = 0; attempt < 80; attempt += 1) { try { if ((await fetch(url)).ok) return; } catch {} await delay(250); } throw new Error(`Endpoint unavailable: ${url}`); }
