import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const HOST = "127.0.0.1";
const PORT = 3210;
const ALLOWED_ORIGINS = new Set([
  "https://jarvis-ir.onrender.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);

// Fixed, harmless application allowlist. No shell, arbitrary command, path, or URL input.
const APPS = Object.freeze({
  calculator: "calc.exe",
  notepad: "notepad.exe",
  explorer: "explorer.exe"
});

let recentActions = [];
function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}
function setCors(req, res) {
  const origin = req.headers.origin;
  if (!ALLOWED_ORIGINS.has(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  // Chromium may request explicit permission for a public HTTPS page to reach localhost.
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  return true;
}
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2048) throw new Error("درخواست بیش از اندازه بزرگ است.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
function launchAllowedApp(appKey) {
  const executable = APPS[appKey];
  if (!executable) throw new Error("این برنامه در فهرست مجاز نیست.");
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
      shell: false
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (!setCors(req, res)) {
    sendJson(res, 403, { ok: false, error: "مبدأ درخواست مجاز نیست." });
    return;
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || "/", "http://" + HOST + ":" + PORT);
  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, {
      ok: true,
      service: "JARVIS Windows Companion",
      platform: os.platform(),
      release: os.release(),
      allowedApps: Object.keys(APPS)
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/open") {
    const now = Date.now();
    recentActions = recentActions.filter(time => now - time < 10000);
    if (recentActions.length >= 6) {
      sendJson(res, 429, { ok: false, error: "برای چند لحظه تعداد درخواست‌ها زیاد شده است." });
      return;
    }
    let body;
    try {
      body = await readJson(req);
    } catch {
      sendJson(res, 400, { ok: false, error: "درخواست معتبر JSON نیست." });
      return;
    }
    const appKey = typeof body.application === "string" ? body.application : "";
    if (!Object.hasOwn(APPS, appKey)) {
      sendJson(res, 400, { ok: false, error: "این برنامه در فهرست مجاز نیست." });
      return;
    }
    try {
      await launchAllowedApp(appKey);
      recentActions.push(now);
      sendJson(res, 200, { ok: true, application: appKey });
    } catch (error) {
      sendJson(res, 500, {
        ok: false,
        error: "بازکردن برنامه در ویندوز ممکن نشد. " + (error.code === "ENOENT" ? "برنامه در این نسخهٔ ویندوز پیدا نشد." : "خطای اجرای برنامه.")
      });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: "مسیر درخواست پیدا نشد." });
});

server.on("error", error => {
  console.error("JARVIS Companion could not start:", error.message);
  process.exitCode = 1;
});
server.listen(PORT, HOST, () => {
  console.log("JARVIS Windows Companion is running on http://127.0.0.1:" + PORT);
  console.log("Allowed apps: Calculator, Notepad, File Explorer.");
  console.log("Keep this window open while using local-control features. Press Ctrl+C to stop.");
});
