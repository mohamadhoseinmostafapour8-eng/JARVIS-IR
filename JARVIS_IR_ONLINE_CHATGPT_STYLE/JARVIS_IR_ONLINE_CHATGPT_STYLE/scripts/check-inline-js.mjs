import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const htmlPath = join(root, "index.html");
const html = readFileSync(htmlPath, "utf8");
const serverPath = join(root, "server.mjs");
const server = readFileSync(serverPath, "utf8");
const companionPath = join(root, "windows-companion", "server.mjs");
const companion = readFileSync(companionPath, "utf8");

const requiredHtmlContracts = [
  ["global local-storage reader", /function\s+readLocal\s*\(/],
  ["global local-storage writer", /function\s+writeLocal\s*\(/],
  ["local calendar date helper", /function\s+localDateKey\s*\(/],
  ["single in-flight chat guard", /let\s+askInProgress\s*=\s*false/],
  ["chat history navigation", /data-dash="history"/],
  ["Stark Lab navigation", /data-dash="starklab"/],
  ["Stark Lab route", /starklab:\{/],
  ["Stark Lab calculation actions", /stark-voltage[\s\S]*stark-power[\s\S]*stark-speed/],
  ["local companion app controls", /data-local-app="calculator"[\s\S]*data-local-app="notepad"[\s\S]*data-local-app="explorer"/],
  ["local companion chat command integration", /function\s+detectLocalAppCommand/],
  ["local companion confirmation", /window\.confirm\("اجازه می‌دهی JARVIS برنامهٔ/ ]
];

for (const [label, pattern] of requiredHtmlContracts) {
  if (!pattern.test(html)) throw new Error(`Missing frontend contract: ${label}`);
}

if (/const\s+readLocal\s*=/.test(html)) {
  throw new Error("readLocal must remain a shared top-level helper, not a nested shadow.");
}

const requiredServerContracts = [
  ["health endpoint", /app\.get\("\/health"/],
  ["speech transcription endpoint", /app\.post\("\/transcribe"/],
  ["text-to-speech endpoint", /app\.post\("\/api\/tts"/],
  ["optional ElevenLabs cloud TTS", /ELEVENLABS_API_KEY[\s\S]*ELEVENLABS_VOICE_ID[\s\S]*eleven_v3/],
  ["image analysis endpoint", /app\.post\("\/api\/vision-chat"/],
  ["worksheet endpoint", /app\.post\("\/api\/worksheet"/],
  ["chat endpoint", /app\.post\(\["\/chat"/]
];

for (const [label, pattern] of requiredServerContracts) {
  if (!pattern.test(server)) throw new Error(`Missing server contract: ${label}`);
}
const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;

for (let index = 0; index < blocks.length; index += 1) {
  const [, attributes, source] = blocks[index];
  if (/\bsrc\s*=/.test(attributes)) continue;
  const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1];
  if (type && !/(java|ecma)script|module/i.test(type)) continue;
  if (!source.trim()) continue;
  new Script(source, { filename: `index.html:inline-script-${index + 1}` });
  checked += 1;
}

if (checked === 0) {
  throw new Error("No inline JavaScript blocks were found to validate.");
}

const requiredCompanionContracts = [
  ["loopback-only listener", /server\.listen\(PORT, HOST/],
  ["fixed executable allowlist", /const APPS = Object\.freeze/],
  ["shell execution disabled", /shell: false/],
  ["strict allowed website origin", /https:\/\/jarvis-ir\.onrender\.com/]
];
for (const [label, pattern] of requiredCompanionContracts) {
  if (!pattern.test(companion)) throw new Error(`Missing companion safety contract: ${label}`);
}
for (const forbidden of [/shell:\s*true/, /execSync\s*\(/]) {
  if (forbidden.test(companion)) throw new Error("Unsafe command execution pattern found in the local companion.");
}

console.log(`JARVIS check passed: ${checked} inline JavaScript block(s) parsed successfully.`);
