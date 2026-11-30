// Descarga las miniaturas de personajes KayKit de Kay Lousberg (CC0, www.kaylousberg.com)
// desde sus repositorios oficiales y las aligera: solo se conservan las animaciones
// «Idle» y «Lie_Idle». Resultado en public/models/characters/.
// Uso: node scripts/fetch-characters.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';

const SOURCES = [
  ['KayKit-Character-Pack-Adventures-1.0', 'Characters/gltf', ['Barbarian', 'Knight', 'Mage', 'Rogue', 'Rogue_Hooded']],
  ['KayKit-Character-Pack-Skeletons-1.0', 'characters/gltf', ['Skeleton_Mage', 'Skeleton_Minion', 'Skeleton_Rogue', 'Skeleton_Warrior']],
];
const KEEP = new Set(['Idle', 'Lie_Idle']);
const ua = { headers: { 'User-Agent': 'forjamesa-build' } };
const out = path.resolve('public/models/characters');
await fs.mkdir(out, { recursive: true });
const io = new NodeIO();

for (const [repo, , names] of SOURCES) {
  // Localiza la ruta real de cada .glb en el árbol del repositorio
  const tree = await (await fetch(`https://api.github.com/repos/KayKit-Game-Assets/${repo}/git/trees/main?recursive=1`, ua)).json();
  for (const name of names) {
    const entry = tree.tree.find((x) => x.path.endsWith(`/gltf/${name}.glb`) && /Characters/i.test(x.path));
    if (!entry) throw new Error(`No encuentro ${name} en ${repo}`);
    const res = await fetch(`https://raw.githubusercontent.com/KayKit-Game-Assets/${repo}/main/${entry.path}`, ua);
    if (!res.ok) throw new Error(`${res.status} ${entry.path}`);
    const doc = await io.readBinary(new Uint8Array(await res.arrayBuffer()));
    for (const anim of doc.getRoot().listAnimations()) {
      if (KEEP.has(anim.getName())) continue;
      // Hay que liberar canales y muestreadores; si no, sus datos siguen referenciados
      for (const ch of anim.listChannels()) ch.dispose();
      for (const s of anim.listSamplers()) s.dispose();
      anim.dispose();
    }
    await doc.transform(resample(), prune(), dedup());
    const bin = await io.writeBinary(doc);
    await fs.writeFile(path.join(out, `${name}.glb`), bin);
    console.log(`✓ ${name} ${(bin.byteLength / 1024).toFixed(0)} KB`);
  }
}

await fs.appendFile(
  path.resolve('public/models/CREDITOS.txt'),
  `- KayKit Character Pack: Adventurers 1.0 — https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- KayKit Character Pack: Skeletons 1.0 — https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
  (personajes aligerados: solo animaciones Idle y Lie_Idle)
`,
);
