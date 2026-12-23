// Hand-in program for Turbo Tumble Karts.
// Copies game/ and screenshots/ next to this file into the output
// directory and writes dossier.json there with the kit's library.
// Sandbox-hardened: only ever removes its own known outputs, never
// clears the output root, skips dotfiles, writes fresh files instead
// of copying read-only modes, and treats chmod as best-effort.
import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function tryChmod(p: string, mode: number): void {
  try { chmodSync(p, mode); } catch { /* no-chmod mount: ignore */ }
}

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      copyTree(src, dst);
    } else {
      writeFileSync(dst, readFileSync(src));
      tryChmod(dst, 0o644);
    }
  }
  tryChmod(to, 0o755);
}

if (!existsSync(out)) mkdirSync(out, { recursive: true });
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(out, name), { recursive: true, force: true });
}
for (const part of ['game', 'screenshots']) {
  const src = join(here, part);
  if (existsSync(src)) copyTree(src, join(out, part));
}
mkdirSync(join(out, 'screenshots'), { recursive: true });
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
tryChmod(join(out, 'dossier.json'), 0o644);
console.log('dossier.json written:', dossier.length, 'bytes');
