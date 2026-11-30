// Descarga texturas CC0 de Poly Haven (https://polyhaven.com) para los mapas predefinidos.
// Uso: node scripts/fetch-textures.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const TEXTURES = {
  mazmorra: 'cobblestone_floor_03',
  bosque: 'forest_ground_04',
  taberna: 'old_wood_floor',
  pradera: 'sparse_grass',
  cueva: 'aerial_rocks_02',
  playa: 'coast_sand_01',
  nieve: 'snow_02',
  castillo: 'medieval_blocks_02',
  templo: 'marble_01',
  pantano: 'brown_mud_leaves_01',
  camino: 'grass_path_2',
  musgo: 'mossy_cobblestone',
  tablones: 'dark_wooden_planks',
  ladrillo: 'brick_floor',
  tierra: 'dirt_floor',
  hojas: 'forest_leaves_02',
};

const out = path.resolve('public/textures');
await fs.mkdir(out, { recursive: true });
const ua = { headers: { 'User-Agent': 'forjamesa-build' } };

for (const [key, id] of Object.entries(TEXTURES)) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, ua)).json();
  const url = files?.Diffuse?.['1k']?.jpg?.url;
  if (!url || !url.startsWith('https://dl.polyhaven.org/')) {
    console.error(`✗ ${key}: sin URL de textura difusa`);
    continue;
  }
  const res = await fetch(url, ua);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok || buf[0] !== 0xff || buf[1] !== 0xd8) {
    console.error(`✗ ${key}: descarga inválida`);
    continue;
  }
  await fs.writeFile(path.join(out, `${key}.jpg`), buf);
  console.log(`✓ ${key} (${id}) ${(buf.length / 1024).toFixed(0)} KB`);
}

await fs.writeFile(
  path.join(out, 'CREDITOS.txt'),
  `Texturas de Poly Haven (https://polyhaven.com), dominio público CC0.\n${Object.entries(TEXTURES)
    .map(([k, v]) => `${k}.jpg: https://polyhaven.com/a/${v}`)
    .join('\n')}\n`,
);
