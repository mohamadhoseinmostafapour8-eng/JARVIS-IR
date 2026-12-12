import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const htmlPath = join(root, "index.html");
const html = readFileSync(htmlPath, "utf8");
const blocks = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)];
let checked = 0;

for (let index = 0; index < blocks.length; index += 1) {
  const [, attributes, source] = blocks[index];
  if (/\\bsrc\\s*=/.test(attributes)) continue;
  const type = attributes.match(/\\btype\\s*=\\s*["']([^"']+)["']/i)?.[1];
  if (type && !/(java|ecma)script|module/i.test(type)) continue;
  if (!source.trim()) continue;
  new Script(source, { filename: `index.html:inline-script-${index + 1}` });
  checked += 1;
}

if (checked === 0) {
  throw new Error("No inline JavaScript blocks were found to validate.");
}

console.log(`JARVIS check passed: ${checked} inline JavaScript block(s) parsed successfully.`);
