// Importador de fichas públicas de Nivel20. Lee la misma página que ve cualquier visitante; si la ficha es
// privada o el sitio pide verificación, no se salta nada: se copia y pega desde el navegador (shared/nivel20.ts).
import type { Attack, CharFeature, CharSpell, Nivel20Preview } from '../shared/types.ts';
import { abilityMod, defaultAbilities, proficiencyBonus, SKILLS } from '../shared/rules.ts';
import { CLASS_BY_ID, classLevels, defaultSlots, norm } from '../shared/classes.ts';
import { matchFeatures } from '../shared/features.ts';
import { ABIL, cut, guessSpell, spellByName } from '../shared/nivel20.ts';

export class ImportError extends Error {}

const SITE = 'https://nivel20.com';
const BLOCKED = 'Nivel20 no deja leer esta ficha desde el enlace: es privada o está pidiendo verificación. Cópiala desde tu navegador: en la ficha Ctrl+A y Ctrl+C, y aquí Ctrl+V.';

/** Dirección de la ficha reconstruida a partir de su número: nunca se pide otra cosa a otro sitio. */
export function sheetUrl(input: string): string {
  const m = /^(?:https?:\/\/)?(?:www\.)?nivel20\.com\/games\/dnd-5\/characters\/(\d{1,12})(-[\w-]{0,80})?(?:[/?#].*)?$/i.exec(input.trim());
  if (!m) throw new ImportError('Ese enlace no es el de una ficha. Abre tu ficha en Nivel20 y cópiala con Ctrl+A y Ctrl+C; aquí, Ctrl+V.');
  return `${SITE}/games/dnd-5/characters/${m[1]}${m[2] ?? ''}`;
}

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
  return { value: plain(value), after: html.slice(m.index, m.index + 400) };
}
const num = (f: { value: string } | null, fallback: number) => {
  const n = Number((f?.value ?? '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return f && Number.isFinite(n) ? Math.round(n) : fallback;
};

/** Filas de conjuros de la hoja o de una página de la lista. */
export function parseSpells(page: string): { spells: CharSpell[]; next: number | null } {
  const html = dq(page);
  const heads = [...html.matchAll(/data-floating-title="([^"]*)"[^>]*?data-spell-id="(\d+)"/g)];
  const spells = heads.map((m, i): CharSpell => {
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
  return { spells, next: Number(/data-page="(\d+)"/.exec(html)?.[1]) || null };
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

export function parseSheet(page: string): Nivel20Preview & { professions: string[] } {
  const html = dq(page);
  const name = plain(/<h1 class="content-header-title[^"]*">([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '');
  if (!name || !/category=abilities/.test(html)) throw new ImportError(BLOCKED);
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
  const trained = (f: { after: string } | null) => /^(?!Sin ).*(ompetencia|ericia)/.test(/title="([^"]*)"/.exec(f?.after ?? '')?.[1] ?? '');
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

  const professions = [...new Set([...html.matchAll(/class="spell-list-panel" data-profession-id="(\d+)"/g)].map((m) => m[1]))];
  const portrait = /content="(https:\/\/nivel20\.com\/images\/[^"]+)" property="og:image"/.exec(html)?.[1] ?? '';
  const prepared = Number(/numeric-val[^>]*>\s*(\d+)\s*<\/div>\s*<div class="name[^"]*">\s*preparados/.exec(html)?.[1] ?? 0);
  const maxHp = Math.max(1, num(field(html, 'static', 'hit_points'), 10));
  if (!attacks.length) warnings.push('La ficha no tiene ataques cargados: el golpe desarmado se agrega solo y puedes sumar armas después.');

  return {
    professions,
    portrait,
    warnings,
    character: {
      name: cut(name, 60), race, className, subclass: subclass || undefined, level, abilities, saveProficiencies, skills, attacks,
      ac: num(field(html, 'static', 'armor_normal'), 10), maxHp, hp: maxHp, speed: num(field(html, 'static', 'speed'), 30),
      features: parseFeatures(html), spells: parseSpells(html).spells, slots: slots.some(Boolean) ? slots : fallback,
      spellAbility: main?.spellAbility, preparedMax: prepared || undefined,
    },
  };
}

async function get(url: string, xhr = false): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; character-import)', 'Accept-Language': 'es', ...(xhr ? { 'X-Requested-With': 'XMLHttpRequest' } : {}) },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {
    throw new ImportError('No se pudo conectar con Nivel20. Copia la ficha en tu navegador (Ctrl+A y Ctrl+C) y pégala aquí con Ctrl+V.');
  });
  if (res.status === 404) throw new ImportError('Esa ficha no existe en Nivel20');
  if (res.status !== 200) throw new ImportError(BLOCKED);
  const text = await res.text();
  if (text.length > 4_000_000) throw new ImportError('La página es demasiado grande');
  return text;
}

/** Descarga la ficha y su lista completa de conjuros. */
export async function importFromUrl(input: string): Promise<Nivel20Preview> {
  const url = sheetUrl(input);
  const { professions, ...sheet } = parseSheet(await get(url));
  const spells = new Map((sheet.character.spells ?? []).map((s) => [s.id, s]));
  try {
    for (const p of professions.slice(0, 3))
      for (let page: number | null = 1, n = 0; page && n < 15; n++) {
        const r = parseSpells(await get(`${url}/spell_list?profession_id=${p}&list=known&page=${page}`, true));
        for (const s of r.spells) spells.set(s.id, s);
        page = r.next && r.next > page ? r.next : null;
        if (page) await new Promise((ok) => setTimeout(ok, 250));
      }
  } catch {
    sheet.warnings.push('No se pudo leer toda la lista de conjuros: revisa si falta alguno.');
  }
  sheet.character.spells = [...spells.values()];
  sheet.character.sourceUrl = url;
  return sheet;
}

export function importFromHtml(html: string): Nivel20Preview {
  const { professions: _, ...sheet } = parseSheet(html);
  if (parseSpells(html).next) sheet.warnings.push('El archivo guardado solo trae la primera página de conjuros: agrega los que falten desde la ficha.');
  return sheet;
}

/** Retrato de la ficha: solo imágenes del propio Nivel20. */
export async function fetchPortrait(url: string): Promise<{ data: Buffer; ext: string }> {
  if (!/^https:\/\/nivel20\.com\/images\/[\w./-]+(\?\d+)?$/.test(url) || url.includes('..')) throw new ImportError('Ese retrato no es de Nivel20');
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[res?.headers.get('content-type')?.split(';')[0] ?? ''];
  if (!res?.ok || !ext || Number(res.headers.get('content-length') ?? 0) > 10_000_000) throw new ImportError('No se pudo descargar el retrato');
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 10_000_000) throw new ImportError('El retrato es demasiado grande');
  return { data, ext };
}
