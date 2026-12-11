// Aspecto de las criaturas personalizadas: se deduce del nombre para que un «Ogro acorazado»
// use la miniatura y el icono del ogro en lugar de los genéricos.

const LOOKS: [RegExp, string][] = [
  [/\b(drow|elfo oscuro|elfa oscura)/, 'drow'],
  [/capitan bandido/, 'capitan-bandido'],
  [/hobgoblin/, 'hobgoblin'],
  [/(goblin|trasgo)/, 'goblin'],
  [/bugbear|osgo/, 'bugbear'],
  [/kobold/, 'kobold'],
  [/\bogr[oae]/, 'ogro'],
  [/\btrol/, 'trol'],
  [/minotauro/, 'minotauro'],
  [/gnoll/, 'gnoll'],
  [/\borc[oa]?\b/, 'orco'],
  [/esqueleto/, 'esqueleto'],
  [/zombi/, 'zombi'],
  [/tumulario/, 'tumulario'],
  [/necrofago|ghoul/, 'necrofago'],
  [/sacerdot|clerig|sectari|cultista|acolit|fanatic/, 'sectario'],
  [/bandid|ladron|asesin/, 'bandido'],
  [/guardia|soldado|caballero/, 'guardia'],
];

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Clave de aspecto de un monstruo: la suya si es del bestiario, o la deducida del nombre si es personalizado. */
export function monsterLook(refId: string | null | undefined, name = ''): string {
  const id = refId ?? '';
  if (id.startsWith('srd-')) return id.slice(4);
  const n = strip(name);
  return LOOKS.find(([re]) => re.test(n))?.[1] ?? id;
}
