// `npm run art:pick`: tiny local server for voting on ComfyUI art candidates (no dependencies).
// Serves tools/art-pick/index.html, art-candidates/ (png + index.json) and reads/writes
// apps/workshop/art/paint/picks.json (or apps/world/art/picks.json in --world mode). See docs/WORKSHOP_ART_PIPELINE.md.
// /garden/ and /birthdays/ review the Garden icons and Faery Birthday Test art.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const worldMode = process.argv.includes('--world');
if (worldMode && process.argv.includes('--numberranch')) throw new Error('Choose either --world or --numberranch.');
const numberRanchMode = process.argv.includes('--numberranch');
const candDir = join(root, 'art-candidates', numberRanchMode ? 'numberranch' : worldMode ? 'world' : '');
const picksPath = worldMode
  ? join(root, 'apps', 'world', 'art', 'picks.json')
  : numberRanchMode ? join(root, 'apps', 'numberranch', 'art', 'picks.json')
    : join(root, 'apps', 'workshop', 'art', 'paint', 'picks.json');
const gardenDir = join(root, 'tools', 'garden', 'sprite-lab', 'action-icons');
const gardenVotes = join(gardenDir, 'picks.json');
const birthdayDir = join(root, 'public', 'art', 'workshop', 'birthdays');
const birthdayConfig = join(root, 'apps', 'workshop', 'art', 'faery');
const birthdayVotes = join(birthdayConfig, 'birthdayArtPicks.json');
const PORT = Number(process.env.ART_PICK_PORT ?? (numberRanchMode ? 5216 : worldMode ? 5215 : 5203));
const HOST = worldMode && process.env.ART_PICK_HOST === '::1' ? '::1' : '127.0.0.1';

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };
function writePicks(picksPath, picks) {
  mkdirSync(dirname(picksPath), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(picks).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const tmp = picksPath + '.tmp';
  writeFileSync(tmp, JSON.stringify(sorted, null, 1) + '\n', 'utf8');
  renameSync(tmp, picksPath);
}

function gardenCatalog() {
  const defaults = readJson(join(gardenDir, 'defaults.json'), {});
  const records = readJson(join(gardenDir, 'manifest.json'), []);
  const jobs = {};
  const picks = {};
  for (const [key, { candidate }] of Object.entries(defaults)) {
    const row = records.find(record => record.candidates.includes(candidate));
    if (!row) continue;
    jobs[key] = { file: row.key, workshop: 'JBQ Garden', aspect: 'Action icons',
      part: key.replaceAll('-', ' '), seeds: row.candidates.map((_, index) => index + 1),
      w: 64, h: 64, prompt: row.caption };
    picks[key] = { pick: row.candidates.indexOf(candidate) + 1 };
  }
  return { index: { version: 1, jobs }, picks };
}

function birthdayCatalog() {
  const stories = readJson(join(birthdayConfig, 'birthdayArtManifest.json'), {});
  const jobs = {};
  for (const [id, story] of Object.entries(stories)) {
    for (const kind of ['scene', 'wearable']) {
      const key = id + ':' + kind;
      jobs[key] = {
        file: id, workshop: 'Faery Tale', aspect: kind === 'scene' ? 'Room scene' : 'Wearable',
        part: story.name, kind,
        seeds: Array.from({ length: kind === 'wearable' ? story.wearableCandidates ?? 4 : 4 }, (_, i) => i + 1),
        edition: kind === 'wearable' ? story.wearableEdition : undefined, defaultPick: story[kind],
      };
    }
  }
  return { index: { version: 1, jobs } };
}

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const garden = url.pathname.startsWith('/garden/');
  const birthday = url.pathname.startsWith('/birthdays/');
  if (url.pathname === '/birthdays') {
    res.writeHead(302, { Location: '/birthdays/' });
    res.end();
    return;
  }
  const prefix = birthday ? '/birthdays' : garden ? '/garden' : '';
  const path = decodeURIComponent(url.pathname.slice(prefix.length));
  const candidates = birthday ? birthdayDir : garden ? gardenDir : candDir;
  const votes = birthday ? birthdayVotes : garden ? gardenVotes : picksPath;
  const catalog = birthday ? birthdayCatalog() : garden ? gardenCatalog() : undefined;
  const loadVotes = () => readJson(votes, catalog?.picks ?? {});
  if (req.method === 'GET' && (path === '/' || path === '/index.html')) return send(res, 200, readFileSync(join(here, 'index.html')), 'text/html; charset=utf-8');
  if (req.method === 'GET' && path === '/api/index') return send(res, 200, JSON.stringify(catalog?.index ?? readJson(join(candDir, 'index.json'), { version: 1, jobs: {} })));
  if (req.method === 'GET' && path === '/api/mode') return send(res, 200, JSON.stringify({ world: worldMode && !prefix, numberRanch: numberRanchMode && !prefix }));
  if (req.method === 'GET' && path === '/api/numberranch') {
    const manifestPath = join(candDir, 'manifest.json');
    return send(res, 200, JSON.stringify(numberRanchMode && !prefix
      ? { ...readJson(manifestPath, { horses: [], world: [] }), missingManifest: !existsSync(manifestPath) }
      : null));
  }
  if (req.method === 'GET' && path === '/api/picks') return send(res, 200, JSON.stringify(loadVotes()));
  if (req.method === 'POST' && path === '/api/pick') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      try {
        const { key, pick, comment, status } = JSON.parse(body);
        if (numberRanchMode && !prefix) {
          if (typeof key !== 'string' || !['approved', 'regenerate', 'pending', null].includes(status)) throw new Error('review');
          const manifest = readJson(join(candDir, 'manifest.json'), { horses: [], world: [] });
          const validKeys = new Set([...(manifest.horses ?? []).map(row => `horse:${row.id}`), ...(manifest.world ?? []).map(row => `world:${row.id}`)]);
          if (!validKeys.has(key)) throw new Error('key');
          const picks = loadVotes();
          if (status === null) delete picks[key];
          else picks[key] = { status, ...(typeof comment === 'string' && comment.trim() ? { comment: comment.trim() } : {}) };
          writePicks(votes, picks);
          return send(res, 200, JSON.stringify(picks));
        }
        if (typeof key !== 'string' || (catalog && !Object.hasOwn(catalog.index.jobs, key))) throw new Error('key');
        if (catalog && Number.isInteger(pick) && !catalog.index.jobs[key].seeds.includes(pick)) throw new Error('pick');
        if (birthday && pick === 'shape') throw new Error('pick');
        const picks = loadVotes();
        const cm = typeof comment === 'string' && comment.trim() ? comment.trim() : undefined;
        if (pick === null || pick === undefined) { if (cm) picks[key] = { pick: 'pending', comment: cm }; else delete picks[key]; }
        else if (pick === 'shape' || pick === 'more' || Number.isInteger(pick)) {
          const prev = picks[key];
          const layout = !birthday && Number.isInteger(pick)
            ? readJson(join(candDir, 'index.json'), {}).jobs?.[key]?.patterns?.[pick]?.seed
              ?? (prev?.pick === pick ? prev.patternSeed : undefined)
            : undefined;
          picks[key] = { pick, ...(cm ? { comment: cm } : {}),
            ...(layout !== undefined ? { patternSeed: layout } : {}) };
        }
        else throw new Error('pick');
        writePicks(votes, picks);
        send(res, 200, JSON.stringify(picks));
      } catch (e) { send(res, 400, JSON.stringify({ error: String(e) })); }
    });
    return;
  }
  if (req.method === 'GET' && path.startsWith('/cand/')) {
    const file = normalize(join(candidates, path.slice(6)));
    if (birthday && !/^[a-z0-9-]+-(?:scene|wearable-(?:v[0-9]+-)?(?:front|side))-[1-4]\.webp$/.test(path.slice(6))) {
      return send(res, 404, 'not found', 'text/plain');
    }
    const extensionOk = numberRanchMode && !prefix ? /\.(?:png|webp|jpe?g)$/i.test(file) : file.endsWith(birthday ? '.webp' : '.png');
    if (!file.startsWith(candidates + sep) || !extensionOk || !existsSync(file)) return send(res, 404, 'not found', 'text/plain');
    const type = file.endsWith('.webp') ? 'image/webp' : file.endsWith('.jpg') || file.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
    return send(res, 200, readFileSync(file), type);
  }
  send(res, 404, 'not found', 'text/plain');
});

mkdirSync(candDir, { recursive: true });
server.listen(PORT, HOST, () => console.log(`art:pick  http://${HOST.includes(':') ? `[${HOST}]` : HOST}:${PORT}/   (candidates: ${candDir}, votes: ${picksPath})  |  Garden icons http://${HOST.includes(':') ? `[${HOST}]` : HOST}:${PORT}/garden/  |  Faery birthdays /birthdays/`));
