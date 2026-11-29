import { spawnSync } from 'node:child_process';
import { extname, resolve } from 'node:path';

const [input, output, size, ...extra] = process.argv.slice(2);
if (!input || !output || (size !== undefined && size !== '--720p') || extra.length ||
    extname(output).toLowerCase() !== '.mp4') {
  throw new Error('Usage: npm run store:video -- <input> <output.mp4> [--720p]');
}

const [w, h] = size === '--720p' ? [1280, 720] : [1920, 1080];
const args = [
  '-hide_banner', '-nostdin', '-n', '-i', resolve(input),
  '-map', '0:v:0', '-map', '0:a:0?',
  '-vf', `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-b:v', '8M', '-maxrate', '8M', '-bufsize', '16M',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', resolve(output),
];
const result = spawnSync('ffmpeg', args, { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
