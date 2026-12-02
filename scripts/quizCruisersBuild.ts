import { cp, mkdir, readFile, readdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { AudioManifest } from '../src/audio/audioManifest';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist-quiz-cruisers');

export function quizCruisersBuild(): Plugin {
  return {
    name: 'quiz-cruisers-offline-assets',
    async writeBundle() {
      await rename(path.join(output, 'quiz-cruisers.html'), path.join(output, 'index.html'));
      const pub = path.join(root, 'public');
      const scenes = JSON.parse(await readFile(path.join(root, 'src/data/scenes.json'), 'utf8')) as { file: string }[];
      const audio = JSON.parse(await readFile(path.join(pub, 'audio/manifest.json'), 'utf8')) as AudioManifest;
      const tracks = [...Object.values(audio.sfx), ...Object.values(audio.loops), audio.engine, ...Object.values(audio.music)];
      const assets = [
        ...scenes.map(scene => scene.file),
        'audio/manifest.json',
        ...tracks.map(track => 'audio/' + track.file),
      ];
      for (const asset of new Set(assets)) {
        if (!/^(?:scenes|audio)\/[a-z0-9_/-]+\.(?:png|json|ogg)$/i.test(asset) || asset.startsWith('audio/workshop/')) {
          throw new Error('Unexpected Quiz Cruisers asset path: ' + asset);
        }
        const destination = path.join(output, asset);
        await mkdir(path.dirname(destination), { recursive: true });
        await cp(path.join(pub, asset), destination);
      }
      const source = await readFile(path.join(root, 'shared/legacyProfiles.ts'), 'utf8');
      // A first name may also occur in legitimate quiz content. Match each private ID/name pair.
      const legacyProfiles = [...source.matchAll(/\[['"]([^'"]+)['"],\s*['"]([^'"]+)['"]\]/g)];
      if (!legacyProfiles.length) throw new Error('Unable to check legacy profile names.');
      const gameFiles = await readdir(path.join(output, 'assets'));
      for (const name of gameFiles.filter(file => file.endsWith('.js'))) {
        const body = await readFile(path.join(output, 'assets', name), 'utf8');
        const containsFamilyProfiles = legacyProfiles.some(([, id, name]) => {
          const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp("[\`'\"]" + escaped(id) + "[\`'\"]\\s*,\\s*[\`'\"]" + escaped(name)).test(body);
        });
        if (containsFamilyProfiles) throw new Error('Quiz Cruisers contains a family profile.');
        if (/\b__(?:game|race|challenge|dinoDefeat|animals|trainNear|worldTest|pilot)\b/.test(body)
          || /(?:\.serviceWorker\.register|workshop\.html|FourViewPerf)/.test(body)) {
          throw new Error('Quiz Cruisers contains a web launcher or test hook in ' + name);
        }
      }
    },
  };
}
