/**
 * Assembles the Faery Tale story editor into one self-contained page for publishing.
 * `npx tsx tools/story-edit/dump.ts > tools/story-edit/wording.json` first, then
 * `node tools/story-edit/build.mjs` and publish the printed file as the Artifact.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, f), 'utf8');

const wording = JSON.parse(read('wording.json'));
const words = JSON.parse(read('words.json'));

// JSON inside a <script> must never carry a raw `<`.
const emb = (v) => JSON.stringify(v, null, 1).replace(/</g, '\\u003c');

const extraCss = `<style>
.bn{background:var(--tint);border:1px solid var(--lilac);border-radius:10px;padding:10px 12px;margin:0 0 12px;font-size:14.5px;line-height:1.55}
.bn b{color:var(--lilac)}
.bn button,button.rv{font:inherit;cursor:pointer;border:1px solid var(--edge);background:var(--card);color:var(--ink);border-radius:7px;padding:3px 9px}
.bn button{font-size:13.5px;margin-left:2px}
.bn button:hover,button.rv:hover{border-color:var(--lilac);color:var(--lilac)}
button.rv{font-size:11px;padding:1px 6px;margin-left:6px;line-height:1.4}
</style>
`;

const out = [
  read('page.head.html'),
  extraCss,
  '<script type="application/json" id="data">', emb(wording), '</script>\n',
  '<script type="application/json" id="words">', emb(words), '</script>\n',
  read('page.app.html'),
].join('');

const dest = join(here, 'editor.html');
writeFileSync(dest, out);

const facets = wording.scenarios.reduce((n, s) => n + s.facets.length, 0);
console.log(`${dest}\n${wording.scenarios.length} scenarios, ${facets} challenges, ${out.length} bytes`);
