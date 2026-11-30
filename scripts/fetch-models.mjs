// Descarga los modelos 3D de atrezo de los packs KayKit de Kay Lousberg (CC0, www.kaylousberg.com)
// desde sus repositorios oficiales de GitHub y los deja en public/models/<pack>/.
// Uso: node scripts/fetch-models.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const PACKS = {
  dungeon: { repo: 'KayKit-Dungeon-Remastered-1.0', dir: 'addons/kaykit_dungeon_remastered/Assets/gltf' },
  halloween: { repo: 'KayKit-Halloween-Bits-1.0', dir: 'addons/kaykit_halloween_bits/Assets/gltf' },
  hexagon: { repo: 'KayKit-Medieval-Hexagon-Pack-1.0', dir: 'addons/kaykit_medieval_hexagon_pack/Assets/gltf' },
};

// Ruta relativa dentro de la carpeta gltf de cada pack
export const MODELS = {
  dungeon: [
    'table_long_decorated_A.gltf.glb', 'table_small_decorated_A.gltf.glb', 'chair.gltf.glb', 'stool.gltf.glb', 'barrel_large.gltf.glb',
    'keg_decorated.gltf.glb', 'bed_decorated.gltf.glb', 'shelves.gltf.glb', 'candle_triple.gltf.glb', 'chest_gold.glb', 'crates_stacked.gltf.glb',
    'pillar_decorated.gltf.glb', 'wall_doorway.glb', 'stairs.gltf.glb', 'torch_lit.gltf.glb', 'wall.gltf.glb', 'banner_patternA_red.gltf.glb',
    'sword_shield.gltf.glb', 'coin_stack_large.gltf.glb', 'rubble_large.gltf.glb', 'trunk_large_A.gltf.glb', 'barrier.gltf.glb',
    'table_long_tablecloth_decorated_A.gltf.glb', 'bottle_A_labeled_brown.gltf.glb',
  ],
  halloween: [
    'bench.gltf', 'lantern_standing.gltf', 'shrine_candles.gltf', 'coffin_decorated.gltf', 'gravestone.gltf', 'ribcage.gltf', 'arch.gltf',
    'crypt.gltf', 'pumpkin_orange_jackolantern.gltf', 'tree_dead_large.gltf', 'fence.gltf', 'skull_candle.gltf',
  ],
  hexagon: [
    'decoration/nature/tree_single_A.gltf', 'decoration/nature/tree_single_B.gltf', 'decoration/nature/rock_single_A.gltf',
    'decoration/props/tent.gltf', 'decoration/props/weaponrack.gltf', 'decoration/props/sack.gltf', 'decoration/props/target.gltf',
    'decoration/props/resource_lumber.gltf', 'decoration/props/wheelbarrow.gltf', 'decoration/props/bucket_water.gltf',
  ],
};

const ua = { headers: { 'User-Agent': 'forjamesa-build' } };
const raw = (repo, p) => `https://raw.githubusercontent.com/KayKit-Game-Assets/${repo}/main/${p}`;

async function get(url) {
  const res = await fetch(url, ua);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const outRoot = path.resolve('public/models');
for (const [pack, files] of Object.entries(MODELS)) {
  const { repo, dir } = PACKS[pack];
  for (const rel of files) {
    const out = path.join(outRoot, pack, path.basename(rel).replace('.gltf.glb', '.glb'));
    await fs.mkdir(path.dirname(out), { recursive: true });
    const buf = await get(raw(repo, `${dir}/${rel}`));
    await fs.writeFile(out, buf);
    // .gltf: descarga también sus .bin y texturas (rutas relativas, sin salir de la carpeta)
    if (rel.endsWith('.gltf')) {
      const json = JSON.parse(buf.toString('utf8'));
      const uris = [...(json.buffers ?? []), ...(json.images ?? [])].map((x) => x.uri).filter((u) => u && !u.startsWith('data:'));
      for (const u of uris) {
        const clean = decodeURIComponent(u);
        if (clean.includes('..') || path.isAbsolute(clean)) throw new Error(`URI sospechosa en ${rel}: ${u}`);
        const dest = path.join(path.dirname(out), clean);
        try {
          await fs.access(dest);
        } catch {
          await fs.writeFile(dest, await get(raw(repo, `${dir}/${path.posix.dirname(rel)}/${clean}`.replace('/./', '/'))));
        }
      }
    }
    console.log(`✓ ${pack}/${path.basename(out)}`);
  }
}

await fs.writeFile(
  path.join(outRoot, 'CREDITOS.txt'),
  `Modelos 3D de los packs KayKit de Kay Lousberg (www.kaylousberg.com), licencia CC0 1.0:
- KayKit Dungeon Remastered 1.0 — https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0
- KayKit Halloween Bits 1.0 — https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0
- KayKit Medieval Hexagon Pack 1.0 — https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
`,
);
