// Lee la página completa de una ficha de Nivel20, copiada con el favorito «Copiar ficha». Trae todas las pestañas de una vez.
import type { Attack, CharFeature, CharSpell, Nivel20Preview } from './types.ts';
import { abilityMod, defaultAbilities, proficiencyBonus, SKILLS } from './rules.ts';
import { CLASS_BY_ID, classLevels, defaultSlots, norm } from './classes.ts';
import { matchFeatures } from './features.ts';
import { ABIL, attackWarnings, cut, guessSpell, sheetLink, spellByName } from './nivel20.ts';

/** ¿Es el código de una ficha y no el texto visible? */
export const isPage = (text: string) => /category=abilities/.test(text);

/**
 * Lo que hace el favorito dentro de Nivel20: copia la página que ya se está viendo y, si la ficha tiene conjuros,
 * recorre su lista entera. No envía nada a ningún lado: queda en el portapapeles.
 */
const COPY = `(async()=>{const d=document,l=location,m=/^\\/games\\/[^/]+\\/characters\\/\\d+[^/]*/.exec(l.pathname);
if(!/(^|\\.)nivel20\\.com$/.test(l.hostname)||!m)return alert('Abre primero tu ficha en Nivel20 y vuelve a tocar este favorito.');
const b=d.createElement('button');b.style.cssText='position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:99999;padding:14px 22px;border:0;border-radius:8px;background:#2f6b5c;color:#fff;font:600 17px sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)';b.textContent='Leyendo la ficha…';d.body.append(b);
const c=d.documentElement.cloneNode(true);c.querySelectorAll('script,style,svg,link,noscript,iframe').forEach(e=>e.remove());let t=c.outerHTML;
try{for(const p of new Set([...d.querySelectorAll('.spell-list-panel')].map(e=>e.dataset.professionId)))for(let n=1,i=0;n&&i<15;i++){const r=await fetch(l.origin+m[0]+'/spell_list?profession_id='+p+'&list=known&page='+n,{headers:{'X-Requested-With':'XMLHttpRequest'}});if(!r.ok)break;const h=await r.text();t+=h;const q=+(/data-page=["'](\\d+)/.exec(h)||[])[1]||0;n=q>n?q:0}}catch(e){}
const ok=()=>{b.textContent='Ficha copiada. Vuelve a ForjaMesa y pégala';setTimeout(()=>b.remove(),6000)};
try{await navigator.clipboard.writeText(t);ok()}catch(e){b.textContent='Toca aquí para copiar la ficha';b.onclick=()=>navigator.clipboard.writeText(t).then(ok)}})()`;
export const COPY_BOOKMARK = `javascript:${encodeURIComponent(COPY.replace(/\n/g, ''))}`;

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ' };
const decode = (s: string) =>
  s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? all;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([,.;:)])/g, '$1').trim();

/** Todos los atributos con comillas dobles: el original mezcla, y el navegador las cambia al guardar la página completa. */
const dq = (html: string) =>
  html.replace(/<[a-z][^\s<>]*(?:\s+[^\s=<>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)+/gi, (tag) =>
    tag.replace(/(=\s*)("[^"]*"|'[^']*')/g, (_, eq: string, v: string) => (v[0] === '"' ? eq + v : `${eq}"${v.slice(1, -1).replace(/"/g, '&quot;')}"`)),
  );

/** Valor de un campo editable de la hoja (PG, CA, características…). */
function field(html: string, category: string, name: string): { value: string; after: string } | null {
  const m = new RegExp(`category=${category}&amp;current_value=([^&"]*)&amp;field=${name}(?![\\w])`).exec(html);
  if (!m) return null;
  let value = m[1];
  try {
    value = decodeURIComponent(m[1].replace(/\+/g, ' '));
  } catch {
    /* se deja como venía */
  }
  value = /data-value="([^"]*)"/.exec(value)?.[1] ?? value;
  return { value: plain(value), after: html.slice(m.index + 9, m.index + 400).split('category=')[0] };
}
const num = (f: { value: string } | null, fallback: number) => {
  const n = Number((f?.value ?? '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return f && Number.isFinite(n) ? Math.round(n) : fallback;
};

/** Filas de conjuros: las de la hoja y las páginas de la lista que el favorito agrega al final. */
function parseSpells(html: string): CharSpell[] {
  const heads = [...html.matchAll(/data-floating-title="([^"]*)"[^>]*?data-spell-id="(\d+)"/g)];
  return heads.map((m, i): CharSpell => {
    const block = html.slice(m.index, heads[i + 1]?.index ?? html.length);
    const name = decode(m[1]).trim();
    const level = /Truco/.test(block.slice(0, 2500)) ? 0 : Number(/Nv\.?\s*(\d)/.exec(block)?.[1] ?? /Nivel\s*(\d)/.exec(block)?.[1] ?? 1);
    const button = /button-prepare([^"]*)"/.exec(block);
    const always = /:\s*Conjuros de/i.test(block);
    const own = { prepared: level > 0 && button && !button[1].includes('active') && !always ? false : undefined, always: always || undefined };
    const known = spellByName(name);
    if (known) return { id: known.id, ...own };
    const cols = (/class="row xhidden-sm-down">([\s\S]*?)class="row xhidden-md-up"/.exec(block)?.[1] ?? '').split('</div>').map(plain).filter(Boolean);
    const text = plain(/padding-top: 5px;?">([\s\S]*?)<\/div>/.exec(block)?.[1] ?? '');
    const id = `n20-${m[2]}`;
    return { id, ...own, data: guessSpell(id, name, level, cols[1] ?? '', cols[2] ?? '', cols[3] ?? '', text) };
  });
}

/** Rasgos de raza, clase, subclase y dotes, con su origen según el apartado en que aparecen. */
function parseFeatures(html: string): CharFeature[] {
  const start = html.search(/class="feats-group"/);
  if (start < 0) return [];
  const area = html.slice(start);
  const re = /href="\/games\/dnd-5\/(races|subraces|professions|archetypes)\/[^"]*">([\s\S]*?)<\/a>|<\/i>\s*(Dotes)\s*<\/h3>|data-floating-title="([^"]*)"([^>]*)>/g;
  const out: CharFeature[] = [];
  let source = 'Raza';
  let cls = '';
  for (const m of area.matchAll(re)) {
    if (m[1]) {
      source = plain(m[2]);
      if (m[1] === 'professions') cls = source;
      continue;
    }
    if (m[3]) {
      source = 'Dote';
      continue;
    }
    if (/data-spell-id/.test(m[5])) continue;
    const kind = /href="\/games\/dnd-5\/(\w+)\//.exec(m[5])?.[1];
    if (kind ? !/trait|feat/.test(kind) : !/data-floating-content=/.test(m[5]) && !/data-static-floating/.test(area.slice(m.index - 40, m.index))) continue;
    const name = decode(m[4]).trim();
    const rest = area.slice(m.index + m[0].length, m.index + m[0].length + 4000);
    const tag = plain(/<span class="text-muted">([^<]*)<\/span>/.exec(rest.slice(0, 900))?.[1] ?? '');
    const from = kind === 'feats' ? 'Dote' : /infusi/i.test(tag) ? 'Infusión' : source || cls;
    if (!name || out.some((f) => norm(f.name) === norm(name) && f.source === from)) continue;
    const text = cut(plain(/margin-top: 5px;?">([\s\S]*?)<\/div>/.exec(rest)?.[1] ?? ''), 600);
    out.push({ name, source: from, ...(matchFeatures(name).length || !text ? {} : { text }) });
  }
  return out;
}

/** Lee la página completa de una ficha (la que copia el favorito). Devuelve null si no lo es. */
export function readPage(page: string): Nivel20Preview | null {
  const html = dq(page);
  const name = plain(/<h1 class="content-header-title[^"]*">([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '');
  if (!name || !isPage(html)) return null;
  const warnings: string[] = [];

  const abilities = defaultAbilities();
  for (const [k, a] of Object.entries(ABIL)) abilities[a] = num(field(html, 'abilities', k), 10);

  const race = field(html, 'info', 'race')?.value ?? 'Humano';
  const classes = [...html.matchAll(/href="\/games\/dnd-5\/professions\/[^"]*">(?:<div[\s\S]{0,500}?<\/div>)?\s*([^<]+?)\s*<\/a>\s*Nivel\s*(\d+)/g)].map((m) => ({ name: decode(m[1]).trim(), level: Number(m[2]) }));
  if (!classes.length) warnings.push('No se encontró la clase: elígela tú.');
  const level = Math.max(1, Math.min(20, classes.reduce((n, c) => n + c.level, 0) || 1));
  const className = classes.length > 1 ? classes.map((c) => `${c.name} ${c.level}`).join(' / ') : (classes[0]?.name ?? 'Guerrero');
  const subclass = plain(/href="\/games\/dnd-5\/archetypes\/[^"]*">([^<]+)/.exec(html)?.[1] ?? '');

  const pb = num(field(html, 'static', 'proficiency_bonus'), proficiencyBonus(level));
  // En la página abierta el aviso del ícono ya no está en el código: se mira el dibujo (círculo vacío = sin competencia)
  const trained = (f: { after: string } | null) => {
    const icon = /proficiency-icon fa fa-([\w-]+)/.exec(f?.after ?? '')?.[1];
    return icon ? icon !== 'circle-o' : /^(?!Sin ).*(ompetencia|ericia)/.test(/title="([^"]*)"/.exec(f?.after ?? '')?.[1] ?? '');
  };
  const saveProficiencies = Object.entries(ABIL).filter(([k]) => trained(field(html, 'saving_throws', k))).map(([, a]) => a);
  const skills: Record<string, number> = {};
  for (const s of SKILLS) {
    const f = field(html, 'skills', s.id);
    if (!trained(f)) continue;
    const extra = num(f, 0) - abilityMod(abilities[s.ability]);
    skills[s.id] = extra >= pb * 2 ? 2 : extra < pb ? 0.5 : 1;
  }

  const table = /<span>Ataques<\/span>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? '';
  const attacks = table.split('</tr>').flatMap((row, i): Attack[] => {
    const [n, bonus, damage] = row.split('</td>').map(plain);
    const d = /^(\d+(?:d\d+)?(?:\s*[+-]\s*\d+(?:d\d+)?)*)\s*(.*)$/i.exec(damage ?? '');
    return n && d ? [{ id: `n20-${i}`, name: cut(n, 60), toHit: Number(bonus.replace(/[^\d-]/g, '')) || 0, damage: d[1].replace(/\s/g, ''), damageType: d[2] }] : [];
  });

  const slots = Array(9).fill(0) as number[];
  const at = html.indexOf('Espacios de conjuro por nivel');
  if (at > 0)
    for (const m of html.slice(at, at + 6000).matchAll(/numeric-val">\s*([\d-]+)\s*<\/div>\s*<div class="name text-muted">\s*<span[^>]*>Nivel<\/span>\s*(\d)/g)) slots[Number(m[2]) - 1] = Math.max(0, Number(m[1]) || 0);
  const fallback = defaultSlots({ className, level });
  const main = classLevels({ className, level }).map((c) => CLASS_BY_ID.get(c.name)).find((c) => c?.spellAbility);

  const portrait = /content="(https:\/\/nivel20\.com\/images\/[^"]+)" property="og:image"/.exec(html)?.[1] ?? '';
  const prepared = Number(/numeric-val[^>]*>\s*(\d+)\s*<\/div>\s*<div class="name[^"]*">\s*preparados/.exec(html)?.[1] ?? 0);
  const maxHp = Math.max(1, num(field(html, 'static', 'hit_points'), 10));
  warnings.push(...attackWarnings(attacks, abilities, pb));

  return {
    portrait,
    warnings,
    character: {
      name: cut(name, 60), race, className, subclass: subclass || undefined, level, abilities, saveProficiencies, skills, attacks,
      ac: num(field(html, 'static', 'armor_normal'), 10), maxHp, hp: maxHp, speed: num(field(html, 'static', 'speed'), 30),
      features: parseFeatures(html), spells: [...new Map(parseSpells(html).map((x) => [x.id, x])).values()], slots: slots.some(Boolean) ? slots : fallback,
      sourceUrl: sheetLink(html), spellAbility: main?.spellAbility, preparedMax: prepared || undefined,
    },
  };
}
