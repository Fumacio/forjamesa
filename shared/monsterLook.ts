// Aspecto de las criaturas: se deduce del nombre para que un «Ogro acorazado» o un «Dragón de sombra»
// usen la miniatura y el icono que les tocan en lugar de los genéricos.

/** Criaturas con miniatura propia: su clave es el id sin «srd-». */
const OWN = new Set([
  'kobold', 'bandido', 'guardia', 'sectario', 'rata-gigante', 'goblin', 'esqueleto', 'zombi', 'lobo', 'orco', 'hobgoblin', 'gnoll',
  'bugbear', 'lobo-terrible', 'arana-gigante', 'necrofago', 'oso-pardo', 'capitan-bandido', 'ogro', 'mimico', 'cubo-gelatinoso',
  'lechuzoso', 'minotauro', 'tumulario', 'trol', 'dragon-rojo-joven',
]);

// [patrón, clave, color]. Gana la primera que coincide: lo concreto va antes que lo general.
const LOOKS: [RegExp, string, string?][] = [
  // Nombres compuestos que otra regla confundiría
  [/caballo.*esqueleto/, 'caballo', '#d9d0bd'],
  [/lobo invernal/, 'lobo-terrible', '#dfe8ee'],
  [/(hombre|mujer|ser) (lobo|rata|oso|tigre|jabali)|licantrop/, 'licantropo', '#6a5340'],
  [/hombre lagarto/, 'lagarto-humano', '#5f8a4e'],
  [/perro|mastin|sabueso|chacal|hiena|zorro/, 'perro', '#8a6a48'],
  [/arbol|arbusto|\bent\b|broza|enredadera/, 'planta', '#5f7a3a'],
  [/hongo|chillon|micelio|miconido/, 'hongo', '#8a5aa0'],
  [/^enjambre/, 'enjambre', '#3a3430'],
  [/dragon tortuga|tortuga/, 'tortuga', '#4f7a5a'],
  [/semidragon/, 'lagarto-humano', '#a3261c'],
  [/pseudodragon/, 'dragon', '#a5563a'],
  [/dragon.*azul/, 'dragon', '#2f5fa8'],
  [/dragon.*(blanco|hielo)/, 'dragon', '#dfe8ee'],
  [/dragon.*(negro|sombra)/, 'dragon', '#2a2a30'],
  [/dragon.*verde/, 'dragon', '#3f7a3a'],
  [/dragon.*bronce/, 'dragon', '#8a7a3a'],
  [/dragon.*cobre/, 'dragon', '#b5693a'],
  [/dragon.*oropel/, 'dragon', '#c2a04a'],
  [/dragon.*oro\b/, 'dragon', '#e0b030'],
  [/dragon.*plata/, 'dragon', '#b8c0c8'],
  [/dragon|guiverno|wyvern/, 'dragon', '#a3261c'],
  [/behir/, 'dragon', '#3a5fa0'],
  [/mimeto/, 'mimico'],
  [/oso lechuza/, 'lechuzoso'],
  [/oso polar/, 'oso-pardo', '#e8e6de'],
  [/oso negro/, 'oso-pardo', '#2c2826'],
  [/\boso\b/, 'oso-pardo'],
  [/cubo/, 'cubo-gelatinoso'],
  [/guardian escudo|golem|homunculo/, 'golem', '#8d8a84'],
  [/armadura animada/, 'golem', '#9aa3ad'],
  [/espada voladora/, 'espada'],
  [/alfombra/, 'manto', '#8a3a5a'],
  [/\bmanto\b|mantoscuro/, 'manto', '#2c2a34'],
  [/gargola/, 'gargola', '#7a7873'],
  [/sahuagin|sirenido|merrow|triton/, 'sirenido', '#3f8a86'],
  [/saga|bruja|hechicera/, 'bruja'],
  [/arpia/, 'arpia', '#8a6a8a'],
  [/medusa/, 'medusa'],
  [/draña|drana/, 'arana-gigante'],
  [/ettercap|arana|tarantula/, 'arana-gigante'],
  // No muertos
  [/momia/, 'momia'],
  [/vampir/, 'vampiro'],
  [/liche/, 'liche'],
  [/fantasma|espectro|aparicion|sombra|banshee|acechador invisible/, 'fantasma', '#bcd6e8'],
  [/\bgul\b|ghast|ghoul|necrofago/, 'necrofago'],
  [/esqueleto/, 'esqueleto'],
  [/zombi/, 'zombi'],
  [/tumulario/, 'tumulario'],
  // Elementales y genios
  [/elemental de fuego|fuego fatuo|magmin|mephit de magma|salamandra|\bazer\b/, 'fuego', '#ff8a2a'],
  [/elemental de agua|mephit de vapor/, 'agua', '#3f8fc8'],
  [/elemental de aire|mephit de polvo/, 'aire', '#cfe0ea'],
  [/elemental de tierra|xorn/, 'tierra', '#7a6248'],
  [/mephit/, 'diablillo', '#a8dcee'],
  [/djinn|ifrit|efreet|genio/, 'genio', '#3f7fc0'],
  // Infernales y celestiales
  [/diablillo|quasit|dretch|lemur/, 'diablillo', '#a8483a'],
  [/diablo|balor|marilith|glabrezu|hezrou|nalfeshnee|vrock|erinia|sucubo|incubo|rakshasa|demonio|\boni\b/, 'demonio', '#9a2f28'],
  [/\bdeva\b|planetar|solar|angel/, 'angel'],
  // Gigantes
  [/^gigante|ettin|ciclope|titan/, 'gigante', '#b89a80'],
  // Cienos y rarezas
  [/cieno|pudin|gelatina|bocon/, 'cieno', '#7a9a4a'],
  [/kraken|pulpo|aboleth|otyugh|lacero|chuul|grick/, 'pulpo', '#6a5a8a'],
  [/gusano|remorhaz/, 'gusano', '#8a4a6a'],
  [/hidra/, 'hidra', '#4a7a52'],
  [/tarasca|tiranosaurio|dinosaurio|velociraptor/, 'dinosaurio', '#6f7a48'],
  [/triceratops|rinoceronte|bulette|gorgon/, 'rinoceronte', '#7f7a72'],
  [/plesiosaurio/, 'hidra', '#4f7a8a'],
  // Bestias y monstruosidades
  [/grifo|hipogrifo|quimera|manticora/, 'grifo', '#a8834e'],
  [/esfinge|lamia/, 'felino', '#c9a05a'],
  [/centauro/, 'centauro', '#7a5236'],
  [/pegaso/, 'caballo-alado', '#eceae4'],
  [/unicornio/, 'caballo', '#eceae4'],
  [/pesadilla/, 'caballo', '#26222a'],
  [/caballito de mar|tiburon|orca|mordedor|delfin/, 'pez', '#5f7f96'],
  [/caballo|\bponi\b|\bmula\b|camello/, 'caballo', '#7a5236'],
  [/ciervo|\balce\b|cabra|carnero/, 'ciervo', '#8a6240'],
  [/jabali/, 'jabali', '#5a4232'],
  [/elefante|mamut/, 'elefante', '#86807a'],
  [/leon\b|tigre|pantera|\bgato\b|felino/, 'felino', '#c08a4a'],
  [/simio|babuino|mono\b|gorila/, 'simio', '#4a3a30'],
  [/monstruo corrosivo|ankheg|escarabajo|ciempies|avispa|estirge|insecto/, 'insecto', '#7a5a30'],
  [/escorpion/, 'escorpion', '#6a4a2a'],
  [/cangrejo/, 'cangrejo', '#b0563a'],
  [/basilisco|cocodrilo|lagarto/, 'reptil', '#5f7a48'],
  [/\brana\b|\bsapo\b/, 'rana', '#5f8a42'],
  [/serpiente|\bnaga\b|couatl/, 'serpiente', '#5a8a4a'],
  [/murcielago/, 'murcielago', '#3a302c'],
  [/aguila|buho|buitre|cuervo|halcon|cocatriz|\broc\b|pico de hacha|\bave\b/, 'ave', '#7a5a3a'],
  [/huargo/, 'lobo-terrible'],
  [/\blobo\b/, 'lobo'],
  [/\brata\b|tejon|comadreja/, 'rata-gigante'],
  // Humanoides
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
  [/grimlock/, 'orco'],
  [/\borc[oa]?\b/, 'orco'],
  [/driade|duende|satiro|\bhada\b/, 'hada', '#7ab87a'],
  [/duergar|enan[oa]|gnom[oa]/, 'enano'],
  [/doppelganger/, 'fantasma', '#b8b4ae'],
  [/archimago|\bmag[oa]\b|druid|brujo/, 'mago'],
  [/sacerdot|clerig|sectari|cultista|acolit|fanatic/, 'sectario'],
  [/bandid|ladron|asesin|espia|batidor/, 'bandido'],
  [/berserker|guerrero|gladiador|barbar|maton/, 'guerrero'],
  [/guardia|soldado|caballero|veterano|noble/, 'guardia'],
  [/plebey|aldean/, 'aldeano'],
];

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const cache = new Map<string, { key: string; color?: string }>();

/** Aspecto de un monstruo: el suyo si tiene miniatura propia, o el deducido del nombre. El color solo viene si la figura lo admite. */
export function lookOf(refId: string | null | undefined, name = ''): { key: string; color?: string } {
  const id = refId ?? '';
  const own = id.startsWith('srd-') ? id.slice(4) : '';
  if (OWN.has(own)) return { key: own };
  // Los del bestiario se miran por su id: el DM puede haber renombrado la ficha
  const n = own ? own.replace(/-/g, ' ') : strip(name);
  let look = cache.get(n);
  if (!look) {
    const found = LOOKS.find(([re]) => re.test(n));
    look = found ? { key: found[1], color: found[2] } : { key: '' };
    cache.set(n, look);
  }
  return look.key ? look : { key: own || id };
}

export const monsterLook = (refId: string | null | undefined, name = '') => lookOf(refId, name).key;

const KEYS = new Set([...OWN, ...LOOKS.map(([, k]) => k)]);
/** ¿Tiene figura propia o de su familia? Si no, se usa la genérica teñida con el color de la ficha. */
export const hasLook = (refId: string | null | undefined, name = '') => KEYS.has(monsterLook(refId, name));
