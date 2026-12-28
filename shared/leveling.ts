// Subir de nivel: qué gana un personaje en su próximo nivel, qué tiene que elegir y cómo queda la ficha.
import type { Ability, Character, CharFeature } from './types.ts';
import { abilityMod, proficiencyBonus } from './rules.ts';
import { CLASS_BY_ID, CLASSES, classLevels, defaultSlots, norm, preparedLimit } from './classes.ts';
import { autoFeatures, FEATURES, resourcesOf, SUBCLASSES } from './features.ts';
import { SPELL_BY_ID, type Spell } from './spells.ts';

const ASI: Record<string, number[]> = { guerrero: [4, 6, 8, 12, 14, 16, 19], picaro: [4, 8, 10, 12, 16, 19] };
const SUB_AT: Record<string, number> = { brujo: 1, clerigo: 1, hechicero: 1, druida: 2, mago: 2 };
/** Subclases del manual; las que tienen rasgos en la biblioteca los añaden solas. */
const MORE_SUBS: Record<string, string[]> = {
  artifice: ['Alquimista', 'Artillero', 'Herrero de batalla'], barbaro: ['Senda del guerrero totémico'], bardo: ['Colegio del valor'], brujo: ['El Archihada', 'El Gran Antiguo'],
  clerigo: ['Dominio del conocimiento', 'Dominio de la guerra', 'Dominio de la luz', 'Dominio de la naturaleza', 'Dominio de la tempestad', 'Dominio del engaño'],
  druida: ['Círculo de la luna'], explorador: ['Señor de las bestias'], guerrero: ['Maestro de batalla', 'Caballero sobrenatural'], hechicero: ['Magia salvaje'],
  mago: ['Escuela de abjuración', 'Escuela de adivinación', 'Escuela de conjuración', 'Escuela de encantamiento', 'Escuela de ilusionismo', 'Escuela de nigromancia', 'Escuela de transmutación'],
  monje: ['Camino de la sombra', 'Camino de los cuatro elementos'], paladin: ['Juramento de los ancianos', 'Juramento de venganza'], picaro: ['Asesino', 'Bribón arcano'],
};
/** Mínimo de 13 para entrar o salir de cada clase (basta una de cada grupo). */
const NEEDS: Record<string, Ability[][]> = {
  artifice: [['int']], barbaro: [['str']], bardo: [['cha']], brujo: [['cha']], clerigo: [['wis']], druida: [['wis']], explorador: [['dex'], ['wis']], guerrero: [['str', 'dex']],
  hechicero: [['cha']], mago: [['int']], monje: [['dex'], ['wis']], paladin: [['str'], ['cha']], picaro: [['dex']],
};

const at = (steps: [number, number][], lv: number) => steps.reduce((n, [l, v]) => (lv >= l ? v : n), 0);
const CANTRIPS: Record<string, [number, number][]> = {
  artifice: [[1, 2], [10, 3], [14, 4]], bardo: [[1, 2], [4, 3], [10, 4]], brujo: [[1, 2], [4, 3], [10, 4]], clerigo: [[1, 3], [4, 4], [10, 5]], druida: [[1, 2], [4, 3], [10, 4]],
  hechicero: [[1, 4], [4, 5], [10, 6]], mago: [[1, 3], [4, 4], [10, 5]],
};
const KNOWN: Record<string, number[]> = {
  bardo: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22],
  brujo: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  explorador: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
  hechicero: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
};
const INVOCATIONS_AT: [number, number][] = [[2, 2], [5, 3], [7, 4], [9, 5], [12, 6], [15, 7], [18, 8]];
const METAMAGIC_AT: [number, number][] = [[3, 2], [10, 3], [17, 4]];

export interface Option {
  name: string;
  text: string;
  min?: number; // nivel de clase
}
export const STYLES: Option[] = [
  { name: 'Arquería', text: '+2 a los ataques a distancia.' },
  { name: 'Defensa', text: '+1 a la CA con armadura.' },
  { name: 'Duelo', text: '+2 al daño con un arma en una mano y la otra libre o con escudo.' },
  { name: 'Combate con armas grandes', text: 'Repites los 1 y 2 de daño con armas a dos manos.' },
  { name: 'Protección', text: 'Con escudo, tu reacción da desventaja a quien ataque a un aliado a 5 pies.' },
  { name: 'Combate con dos armas', text: 'Sumas tu característica al daño de la segunda arma.' },
];
const STYLE_BY: Record<string, string[]> = { guerrero: STYLES.map((s) => s.name), paladin: ['Defensa', 'Duelo', 'Combate con armas grandes', 'Protección'], explorador: ['Arquería', 'Defensa', 'Duelo', 'Combate con dos armas'] };
export const INVOCATIONS: Option[] = [
  { name: 'Descarga agónica', text: 'Sumas CAR al daño de cada rayo de Descarga sobrenatural.' },
  { name: 'Descarga repulsora', text: 'Descarga sobrenatural empuja 10 pies.' },
  { name: 'Lanza sobrenatural', text: 'Descarga sobrenatural llega a 300 pies.' },
  { name: 'Armadura de sombras', text: 'Armadura de mago sobre ti, a voluntad.' },
  { name: 'Vigor infernal', text: 'Falsa vida sobre ti, a voluntad, como conjuro de nivel 1.' },
  { name: 'Vista del diablo', text: 'Ves con normalidad en la oscuridad, incluso mágica, hasta 120 pies.' },
  { name: 'Influencia seductora', text: 'Competencia en Engaño y Persuasión.' },
  { name: 'Máscara de muchas caras', text: 'Disfrazarse a voluntad.' },
  { name: 'Mirada de dos mentes', text: 'Percibes por los sentidos de un humanoide voluntario.' },
  { name: 'Ojos del guardián de las runas', text: 'Lees cualquier escritura.' },
  { name: 'Visión sobrenatural', text: 'Detectar magia a voluntad.' },
  { name: 'Visiones brumosas', text: 'Imagen silenciosa a voluntad.' },
  { name: 'Libro de secretos antiguos', text: 'Aprendes y lanzas rituales de cualquier clase (Pacto del grimorio).' },
  { name: 'Fango de la mente', text: 'Ralentizar una vez por descanso largo con un espacio de pacto.', min: 5 },
  { name: 'Uno con las sombras', text: 'En penumbra u oscuridad, te vuelves invisible con tu acción si te quedas quieto.', min: 5 },
  { name: 'Filo sediento', text: 'Dos ataques con tu arma de pacto (Pacto del filo).', min: 5 },
  { name: 'Paso ascendente', text: 'Levitar sobre ti a voluntad.', min: 9 },
  { name: 'Susurros de la tumba', text: 'Hablar con los muertos a voluntad.', min: 9 },
  { name: 'Bebedor de vida', text: 'Tu arma de pacto suma CAR de daño necrótico (Pacto del filo).', min: 12 },
  { name: 'Maestro de las mil formas', text: 'Alterar el propio aspecto a voluntad.', min: 15 },
];
export const METAMAGIC: Option[] = [
  { name: 'Metamagia: Conjuro acelerado', text: '2 puntos: un conjuro de acción pasa a acción adicional.' },
  { name: 'Metamagia: Conjuro gemelo', text: 'Cuesta su nivel: un conjuro de un objetivo afecta a dos.' },
  { name: 'Metamagia: Conjuro potenciado', text: '1 punto: repites hasta CAR dados de daño.' },
  { name: 'Metamagia: Conjuro sutil', text: '1 punto: sin gestos ni palabras.' },
  { name: 'Metamagia: Conjuro cuidadoso', text: '1 punto: hasta CAR criaturas superan la salvación.' },
  { name: 'Metamagia: Conjuro distante', text: '1 punto: el doble de alcance.' },
  { name: 'Metamagia: Conjuro extendido', text: '1 punto: el doble de duración.' },
  { name: 'Metamagia: Conjuro intensificado', text: '3 puntos: un objetivo tiene desventaja en su primera salvación.' },
];
export const PACTS: Option[] = [
  { name: 'Pacto del filo', text: 'Creas un arma mágica con tu acción.' },
  { name: 'Pacto de la cadena', text: 'Encontrar familiar, con formas especiales.' },
  { name: 'Pacto del grimorio', text: 'Tres trucos más de cualquier clase.' },
];
/** Dotes que además suben una característica. */
export const HALF_FEATS: Record<string, Ability[]> = {
  Atleta: ['str', 'dex'], Observador: ['int', 'wis'], Resistente: ['str', 'dex', 'con', 'int', 'wis', 'cha'], 'Mente aguda': ['int'], 'Luchador de taberna': ['str', 'con'], 'Maestro en armadura pesada': ['str'],
};
export const FEATS = FEATURES.filter((f) => f.source === 'Dote');

const list = (s: string) => s.trim().split(/\s+/);
/** Conjuros de cada clase, de los que hay en la biblioteca. */
export const CLASS_SPELLS: Record<string, string[]> = {
  artifice: list(`rociada-venenosa salpicadura-acida descarga-fuego luz mano-de-mago mensaje guia prestidigitacion rayo-de-escarcha reparar resistencia contacto-electrizante luces-danzantes estabilizar latigo-de-espinas crear-hoguera escarchar estallido-de-trueno
    absorber-elementos alarma curar-heridas detectar-magia disfrazarse retirada-expeditiva fuego-feerico falsa-vida caida-de-pluma grasa identificar salto zancada-prodigiosa purificar-comida santuario
    auxilio cerradura-arcana contorno-borroso llama-permanente vision-en-la-oscuridad potenciar-caracteristica agrandar-reducir calentar-metal invisibilidad restablecimiento-menor levitar arma-magica ver-invisibilidad trepar-cual-aracnido telarana
    crear-comida-y-agua disipar-magia volar acelerar proteccion-contra-la-energia revivir respirar-bajo-el-agua ojo-arcano libertad-de-movimiento piel-de-piedra moldear-la-piedra restablecimiento-mayor`),
  bardo: list(`luces-danzantes luz mano-de-mago mensaje reparar ilusion-menor prestidigitacion impacto-certero burla-cruel amistad proteccion-contra-armas estallido-de-trueno
    perdicion hechizar-persona comprender-idiomas curar-heridas detectar-magia disfrazarse fuego-feerico caida-de-pluma palabra-de-curacion heroismo identificar zancada-prodigiosa imagen-silenciosa dormir hablar-con-animales ola-atronadora sirviente-invisible susurros-disonantes risa-horrible
    ceguera-sordera corona-de-locura detectar-pensamientos potenciar-caracteristica calentar-metal inmovilizar-persona invisibilidad abrir restablecimiento-menor localizar-objeto ver-invisibilidad hacer-anicos silencio sugestion zona-de-verdad
    lanzar-maldicion clarividencia disipar-magia miedo patron-hipnotico imagen-mayor hablar-con-los-muertos nube-apestosa don-de-lenguas palabra-de-curacion-en-masa
    confusion puerta-dimensional libertad-de-movimiento invisibilidad-mejorada localizar-criatura polimorfar dominar-persona restablecimiento-mayor inmovilizar-monstruo curar-heridas-en-masa alzar-a-los-muertos escudrinar circulo-de-teletransporte estatica-sinaptica
    mirada-penetrante sugestion-en-masa vision-verdadera espada-arcana regenerar resurreccion teletransporte dominar-monstruo mente-en-blanco palabra-de-poder-aturdir prevision palabra-de-poder-matar palabra-de-poder-sanar`),
  brujo: list(`toque-helado descarga-sobrenatural mano-de-mago ilusion-menor rociada-venenosa prestidigitacion impacto-certero proteccion-contra-armas amistad tanido-funebre crear-hoguera escarchar estallido-de-trueno
    armadura-de-agathys brazos-de-hadar hechizar-persona comprender-idiomas retirada-expeditiva maleficio reprension-infernal resguardo-del-bien-y-el-mal sirviente-invisible rayo-de-bruja
    nube-de-dagas corona-de-locura oscuridad inmovilizar-persona invisibilidad imagen-multiple paso-brumoso rayo-debilitador hacer-anicos trepar-cual-aracnido sugestion latigazo-mental
    contrahechizo disipar-magia miedo volar forma-gaseosa hambre-de-hadar patron-hipnotico imagen-mayor quitar-maldicion don-de-lenguas toque-vampirico invocar-muerto-viviente
    destierro marchitar puerta-dimensional inmovilizar-monstruo escudrinar estatica-sinaptica circulo-de-la-muerte mirada-penetrante sugestion-en-masa vision-verdadera dedo-de-la-muerte desplazamiento-entre-planos dominar-monstruo palabra-de-poder-aturdir prevision palabra-de-poder-matar`),
  clerigo: list(`guia luz reparar resistencia llama-sagrada estabilizar taumaturgia tanido-funebre palabra-radiante
    perdicion bendecir orden-imperiosa crear-o-destruir-agua curar-heridas detectar-magia saeta-guia palabra-de-curacion infligir-heridas resguardo-del-bien-y-el-mal purificar-comida santuario escudo-de-la-fe
    auxilio augurio ceguera-sordera llama-permanente potenciar-caracteristica inmovilizar-persona restablecimiento-menor localizar-objeto plegaria-de-curacion silencio arma-espiritual zona-de-verdad
    animar-a-los-muertos baliza-de-esperanza lanzar-maldicion clarividencia crear-comida-y-agua luz-del-dia disipar-magia palabra-de-curacion-en-masa proteccion-contra-la-energia quitar-maldicion revivir hablar-con-los-muertos espiritus-guardianes don-de-lenguas
    destierro guarda-contra-la-muerte libertad-de-movimiento guardian-de-la-fe localizar-criatura moldear-la-piedra comunion contagio descarga-de-llamas restablecimiento-mayor plaga-de-insectos curar-heridas-en-masa alzar-a-los-muertos escudrinar amanecer
    barrera-de-cuchillas danar curar festin-de-heroes vision-verdadera tormenta-de-fuego desplazamiento-entre-planos regenerar resurreccion terremoto`),
  druida: list(`druidismo guia reparar rociada-venenosa producir-llama resistencia shillelagh latigo-de-espinas crear-hoguera escarchar estallido-de-trueno
    absorber-elementos hechizar-persona crear-o-destruir-agua curar-heridas detectar-magia enredar fuego-feerico nube-de-oscurecimiento buenas-bayas palabra-de-curacion salto zancada-prodigiosa purificar-comida hablar-con-animales ola-atronadora
    piel-robliza vision-en-la-oscuridad potenciar-caracteristica esfera-flamigera rafaga-de-viento calentar-metal inmovilizar-persona restablecimiento-menor localizar-objeto rayo-lunar paso-sin-rastro crecimiento-espinoso
    llamar-al-relampago invocar-animales luz-del-dia disipar-magia tierra-en-erupcion proteccion-contra-la-energia tormenta-de-aguanieve respirar-bajo-el-agua muro-de-viento
    marchitar confusion invocar-seres-del-bosque libertad-de-movimiento tormenta-de-hielo localizar-criatura polimorfar moldear-la-piedra piel-de-piedra muro-de-fuego contagio invocar-elemental restablecimiento-mayor plaga-de-insectos curar-heridas-en-masa escudrinar
    curar festin-de-heroes rayo-solar tormenta-de-fuego desplazamiento-entre-planos regenerar terremoto explosion-solar prevision`),
  explorador: list(`absorber-elementos alarma curar-heridas detectar-magia golpe-apresador nube-de-oscurecimiento buenas-bayas marca-del-cazador salto zancada-prodigiosa hablar-con-animales enredar
    piel-robliza vision-en-la-oscuridad restablecimiento-menor localizar-objeto paso-sin-rastro silencio crecimiento-espinoso invocar-animales luz-del-dia proteccion-contra-la-energia respirar-bajo-el-agua muro-de-viento
    invocar-seres-del-bosque libertad-de-movimiento localizar-criatura piel-de-piedra`),
  hechicero: list(`salpicadura-acida toque-helado luces-danzantes descarga-fuego luz mano-de-mago reparar mensaje ilusion-menor rociada-venenosa prestidigitacion rayo-de-escarcha contacto-electrizante impacto-certero amistad proteccion-contra-armas crear-hoguera escarchar estallido-de-trueno
    absorber-elementos manos-ardientes hechizar-persona orbe-cromatico comprender-idiomas detectar-magia disfrazarse retirada-expeditiva falsa-vida caida-de-pluma nube-de-oscurecimiento salto armadura-de-mago proyectil-magico rayo-nauseabundo escudo imagen-silenciosa dormir ola-atronadora rayo-de-bruja
    ceguera-sordera contorno-borroso nube-de-dagas corona-de-locura oscuridad vision-en-la-oscuridad detectar-pensamientos potenciar-caracteristica agrandar-reducir rafaga-de-viento inmovilizar-persona invisibilidad abrir levitar imagen-multiple paso-brumoso rayo-abrasador ver-invisibilidad hacer-anicos trepar-cual-aracnido sugestion telarana vortice-deformador latigazo-mental
    parpadeo clarividencia contrahechizo luz-del-dia disipar-magia miedo bola-de-fuego volar forma-gaseosa acelerar patron-hipnotico relampago imagen-mayor proteccion-contra-la-energia tormenta-de-aguanieve ralentizar nube-apestosa don-de-lenguas respirar-bajo-el-agua tierra-en-erupcion
    destierro marchitar confusion puerta-dimensional invisibilidad-mejorada tormenta-de-hielo polimorfar piel-de-piedra muro-de-fuego esfera-vitriolica nube-aniquiladora cono-de-frio dominar-persona inmovilizar-monstruo inmolacion plaga-de-insectos telequinesis circulo-de-teletransporte estatica-sinaptica
    cadena-de-relampagos circulo-de-la-muerte desintegrar mirada-penetrante globo-de-invulnerabilidad sugestion-en-masa rayo-solar vision-verdadera bola-de-fuego-retardada dedo-de-la-muerte tormenta-de-fuego desplazamiento-entre-planos rociada-prismatica invertir-la-gravedad teletransporte
    dominar-monstruo terremoto marchitamiento-horrible nube-incendiaria palabra-de-poder-aturdir explosion-solar lluvia-de-meteoros palabra-de-poder-matar detener-el-tiempo deseo`),
  mago: list(`salpicadura-acida toque-helado luces-danzantes descarga-fuego luz mano-de-mago reparar mensaje ilusion-menor rociada-venenosa prestidigitacion rayo-de-escarcha contacto-electrizante impacto-certero amistad proteccion-contra-armas tanido-funebre crear-hoguera escarchar estallido-de-trueno
    absorber-elementos alarma manos-ardientes hechizar-persona orbe-cromatico comprender-idiomas detectar-magia disfrazarse retirada-expeditiva falsa-vida caida-de-pluma encontrar-familiar disco-flotante nube-de-oscurecimiento grasa identificar salto zancada-prodigiosa armadura-de-mago proyectil-magico resguardo-del-bien-y-el-mal rayo-nauseabundo escudo imagen-silenciosa dormir risa-horrible ola-atronadora sirviente-invisible rayo-de-bruja
    cerradura-arcana ceguera-sordera contorno-borroso nube-de-dagas llama-permanente corona-de-locura oscuridad vision-en-la-oscuridad detectar-pensamientos agrandar-reducir esfera-flamigera rafaga-de-viento inmovilizar-persona invisibilidad abrir levitar localizar-objeto arma-magica flecha-acida imagen-multiple paso-brumoso rayo-debilitador rayo-abrasador ver-invisibilidad hacer-anicos trepar-cual-aracnido sugestion telarana latigazo-mental vortice-deformador
    animar-a-los-muertos lanzar-maldicion parpadeo clarividencia contrahechizo disipar-magia miedo bola-de-fuego volar forma-gaseosa acelerar patron-hipnotico relampago imagen-mayor proteccion-contra-la-energia quitar-maldicion tormenta-de-aguanieve ralentizar nube-apestosa don-de-lenguas toque-vampirico respirar-bajo-el-agua tierra-en-erupcion invocar-muerto-viviente
    ojo-arcano destierro marchitar confusion puerta-dimensional escudo-de-fuego invisibilidad-mejorada tormenta-de-hielo localizar-criatura asesino-fantasmal polimorfar moldear-la-piedra piel-de-piedra muro-de-fuego tentaculos-negros esfera-vitriolica
    nube-aniquiladora cono-de-frio invocar-elemental dominar-persona inmovilizar-monstruo inmolacion escudrinar telequinesis circulo-de-teletransporte muro-de-fuerza estatica-sinaptica amanecer
    cadena-de-relampagos circulo-de-la-muerte desintegrar mirada-penetrante globo-de-invulnerabilidad sugestion-en-masa esfera-congelante rayo-solar vision-verdadera muro-de-hielo bola-de-fuego-retardada dedo-de-la-muerte espada-arcana desplazamiento-entre-planos rociada-prismatica invertir-la-gravedad teletransporte
    dominar-monstruo marchitamiento-horrible nube-incendiaria mente-en-blanco palabra-de-poder-aturdir explosion-solar prevision lluvia-de-meteoros palabra-de-poder-matar detener-el-tiempo deseo`),
  paladin: list(`bendecir orden-imperiosa curar-heridas detectar-magia favor-divino heroismo resguardo-del-bien-y-el-mal purificar-comida escudo-de-la-fe castigo-abrasador castigo-atronador castigo-colerico
    auxilio castigo-marcador encontrar-corcel restablecimiento-menor localizar-objeto arma-magica zona-de-verdad crear-comida-y-agua luz-del-dia disipar-magia quitar-maldicion revivir castigo-cegador manto-del-cruzado
    destierro guarda-contra-la-muerte localizar-criatura castigo-aturdidor castigo-desterrador alzar-a-los-muertos`),
};

const maxSpell = (cls: string, lv: number) => {
  const kind = CLASS_BY_ID.get(cls)?.caster;
  if (kind === 'completo') return Math.min(9, Math.ceil(lv / 2));
  if (kind === 'pacto') return lv >= 17 ? 9 : lv >= 15 ? 8 : lv >= 13 ? 7 : lv >= 11 ? 6 : Math.ceil(lv / 2);
  if (kind === 'medio') return lv < 2 ? 0 : Math.floor((lv + 3) / 4);
  return kind === 'artifice' ? Math.floor((lv + 3) / 4) : 0;
};

export interface LevelPlan {
  cls: string;
  clsName: string;
  clsLevel: number;
  level: number;
  className: string;
  isNew: boolean;
  /** Lo que falta para la multiclase según el manual. */
  missing: string[];
  hitDie: number;
  asi: boolean;
  /** Le toca elegir subclase en este nivel (o debería haberla elegido ya). */
  subclass: string[] | null;
  style: Option[] | null;
  expertise: number;
  invocations: number;
  metamagic: number;
  pact: boolean;
  cantrips: number;
  spells: number;
  /** Prepara de toda su lista: los conjuros que añada son una ayuda, no un límite. */
  prepares: boolean;
  spellLevel: number;
  slots: number[] | null;
  speed: number;
}

const owned = (c: Character) => (c.features ?? autoFeatures(c)).map((f) => norm(f.name));
const mine = (c: Character, names: Option[]) => names.filter((o) => owned(c).includes(norm(o.name))).length;

/** Lo que trae el próximo nivel en esa clase. */
export function planLevel(c: Character, cls: string): LevelPlan {
  const parts = classLevels(c);
  const info = CLASS_BY_ID.get(cls);
  const had = parts.find((p) => p.name === cls)?.level ?? (parts.length ? 0 : c.level);
  const clsLevel = had + 1;
  const isNew = !!parts.length && !parts.some((p) => p.name === cls);
  // «Pícaro 7 / Hechicero 1»: sube el número de la clase elegida; si es nueva, se agrega
  const multi = parts.length > 1 || isNew;
  const className = multi
    ? [...parts.map((p) => ({ ...p, level: p.name === cls ? p.level + 1 : p.level })), ...(isNew ? [{ name: cls, level: 1 }] : [])].map((p) => `${CLASS_BY_ID.get(p.name)!.name} ${p.level}`).join(' / ')
    : c.className.replace(/\d+/, (n) => String(Number(n) + 1));
  const next = { ...c, level: c.level + 1, className };
  const missing = isNew
    ? [...new Set([...parts.map((p) => p.name), cls])].flatMap((id) => (NEEDS[id] ?? []).filter((g) => !g.some((a) => c.abilities[a] >= 13)).map((g) => `${CLASS_BY_ID.get(id)!.name}: 13 en ${g.map((a) => a.toUpperCase()).join(' o ').replace(/STR/g, 'FUE').replace(/DEX/g, 'DES').replace(/WIS/g, 'SAB').replace(/CHA/g, 'CAR')}`))
    : [];
  const subs = [...(SUBCLASSES[cls] ?? []), ...(MORE_SUBS[cls] ?? [])];
  const hasSub = subs.some((s) => norm(c.subclass ?? '').includes(norm(s))) || (parts.length <= 1 && !isNew && !!c.subclass?.trim());
  const cantrips = at(CANTRIPS[cls] ?? [], clsLevel) - (had ? at(CANTRIPS[cls] ?? [], had) : 0);
  const known = KNOWN[cls];
  const prepares = !!info?.prepares && cls !== 'mago';
  const speed = cls === 'barbaro' && clsLevel === 5 ? 10 : cls === 'monje' ? (clsLevel === 2 ? 10 : [6, 10, 14, 18].includes(clsLevel) ? 5 : 0) : 0;
  const styled = owned(c).some((n) => n.startsWith('estilo de combate:'));
  return {
    cls, clsName: info?.name ?? 'Aventurero', clsLevel, level: next.level, className, isNew, missing, hitDie: info?.hitDie ?? 8,
    asi: (ASI[cls] ?? [4, 8, 12, 16, 19]).includes(clsLevel),
    subclass: !info?.hb && !hasSub && clsLevel >= (SUB_AT[cls] ?? 3) ? subs : null,
    style: STYLE_BY[cls] && ((clsLevel === (cls === 'guerrero' ? 1 : 2) && !styled) || (cls === 'guerrero' && clsLevel === 10 && norm(c.subclass ?? '') === 'campeon')) ? STYLES.filter((s) => STYLE_BY[cls].includes(s.name)) : null,
    expertise: (cls === 'picaro' && [1, 6].includes(clsLevel)) || (cls === 'bardo' && [3, 10].includes(clsLevel)) ? 2 : 0,
    invocations: cls === 'brujo' ? Math.min(at(INVOCATIONS_AT, clsLevel) - at(INVOCATIONS_AT, had), Math.max(0, at(INVOCATIONS_AT, clsLevel) - mine(c, INVOCATIONS))) : 0,
    metamagic: cls === 'hechicero' ? at(METAMAGIC_AT, clsLevel) - at(METAMAGIC_AT, had) : 0,
    pact: cls === 'brujo' && clsLevel === 3,
    cantrips,
    spells: known ? known[clsLevel - 1] - (had ? known[had - 1] : 0) + (cls === 'brujo' && [11, 13, 15, 17].includes(clsLevel) ? 1 : 0) : cls === 'mago' ? (clsLevel === 1 ? 6 : 2) : 0,
    prepares, spellLevel: maxSpell(cls, clsLevel),
    slots: info?.caster || (c.slots ?? []).some(Boolean) ? defaultSlots(next) : null, speed,
  };
}

export interface LevelChoice {
  /** Resultado del dado de golpe; sin valor = promedio. */
  roll?: number;
  subclass?: string;
  boost?: Ability[];
  feat?: { name: string; ability?: Ability };
  style?: string;
  expertise?: string[];
  invocations?: string[];
  metamagic?: string[];
  pact?: string;
  spells?: string[]; // trucos y conjuros nuevos
  forget?: string; // conjuro que cambia por otro
}

const averageOf = (die: number) => Math.floor(die / 2) + 1;

/** Conjuros que puede aprender ahora con esa clase. */
export const learnable = (c: Character, p: LevelPlan, all = false): Spell[] =>
  (all ? [...SPELL_BY_ID.values()] : (CLASS_SPELLS[p.cls] ?? []).flatMap((id) => SPELL_BY_ID.get(id) ?? []))
    .filter((s) => s.level <= p.spellLevel && !(c.spells ?? []).some((k) => k.id === s.id))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

/** Rasgos que gana, sin contar los que se eligen de una lista. */
export function freshFeatures(c: Character, p: LevelPlan, subclass?: string): CharFeature[] {
  const next = withSub({ ...c, level: p.level, className: p.className }, subclass);
  // Con una subclase recién elegida también entran sus rasgos de niveles anteriores
  const before = new Set([...autoFeatures(c), ...(c.features ?? [])].map((f) => norm(f.name)));
  return autoFeatures(next).filter((f) => !before.has(norm(f.name)) && !(p.metamagic && f.name.startsWith('Metamagia:')) && !(p.style && f.name.startsWith('Estilo de combate')) && !(p.invocations && f.name === 'Invocaciones sobrenaturales') && !(p.pact && f.name === 'Don del pacto'));
}

const withSub = (c: Character, subclass?: string): Character => (subclass?.trim() ? { ...c, subclass: c.subclass?.trim() && classLevels(c).length > 1 ? `${c.subclass} / ${subclass.trim()}` : subclass.trim() } : c);

/** Ficha después de subir, con una lista de lo que cambió para mostrarla antes de confirmar. */
export function applyLevel(c: Character, p: LevelPlan, o: LevelChoice): { patch: Partial<Character>; changes: string[] } {
  const changes: string[] = [];
  const next = withSub({ ...c, level: p.level, className: p.className }, o.subclass);
  const abilities = { ...c.abilities };
  const feat = o.feat?.name.trim() ? o.feat : undefined;
  const ups = p.asi ? (feat ? (feat.ability ? [feat.ability] : []) : (o.boost ?? [])) : [];
  for (const a of ups) abilities[a] = Math.min(20, abilities[a] + 1);
  next.abilities = abilities;

  // Vida: dado + CON, la CON nueva vale para todos los niveles, y lo que suman raza, linaje y dote
  const names = new Set([...owned(c), ...(feat ? [norm(feat.name)] : [])]);
  const per = (names.has('dureza enana') ? 1 : 0) + (names.has('duro') ? 2 : 0) + (p.cls === 'hechicero' && (names.has('resistencia draconica (linaje)') || norm(o.subclass ?? '') === 'linaje draconico') ? 1 : 0);
  const con = abilityMod(c.abilities.con);
  const conUp = abilityMod(abilities.con) - con;
  const hp = Math.max(1, (o.roll ?? averageOf(p.hitDie)) + con) + per + conUp * p.level + (feat && norm(feat.name) === 'duro' ? 2 * c.level : 0);

  // Ataques: competencia y característica nuevas
  const prof = proficiencyBonus(p.level) - proficiencyBonus(c.level);
  const attacks = c.attacks.map((a) => {
    const base = a.toHit - proficiencyBonus(c.level);
    const pick = (['str', 'dex', c.spellAbility] as (Ability | undefined)[]).filter((x): x is Ability => !!x && base - abilityMod(c.abilities[x]) >= 0 && base - abilityMod(c.abilities[x]) <= 3).sort((x, y) => abilityMod(c.abilities[y]) - abilityMod(c.abilities[x]))[0];
    const up = pick ? abilityMod(abilities[pick]) - abilityMod(c.abilities[pick]) : 0;
    const ranged = (a.range ?? 0) > 10;
    const heavy = /mandoble|espada grande|hacha grande|gran |alabarda|guja|pica|maza grande|garrote grande|martillo grande/i.test(a.name);
    const hit = prof + up + (o.style === 'Arquería' && ranged ? 2 : 0);
    const dmg = up + (o.style === 'Duelo' && !ranged && !heavy ? 2 : 0);
    return hit || dmg ? { ...a, toHit: a.toHit + hit, damage: dmg ? addFlat(a.damage, dmg) : a.damage } : a;
  });

  const extra: CharFeature[] = [];
  if (feat) extra.push({ name: feat.name.trim(), source: 'Dote' });
  const from = (all: Option[], picked: (string | undefined)[] | undefined, prefix = '') => {
    for (const n of picked ?? []) {
      const x = all.find((s) => s.name === n);
      if (x) extra.push({ name: prefix + x.name, source: p.clsName, text: x.text });
    }
  };
  from(STYLES, p.style ? [o.style] : [], 'Estilo de combate: ');
  from(INVOCATIONS, o.invocations);
  from(METAMAGIC, o.metamagic);
  from(PACTS, [o.pact]);
  const fresh = freshFeatures(c, p, o.subclass);
  const features = c.features || extra.length || p.style || p.metamagic || p.invocations ? [...(c.features ?? autoFeatures(c)), ...fresh, ...extra].filter((f, i, a) => a.findIndex((x) => norm(x.name) === norm(f.name)) === i) : undefined;

  const skills = { ...(c.skills ?? {}) };
  for (const s of o.expertise ?? []) skills[s] = 2;
  const saves = [...c.saveProficiencies];
  if (feat && norm(feat.name) === 'resistente' && feat.ability && !saves.includes(feat.ability)) saves.push(feat.ability);
  if (p.cls === 'picaro' && p.clsLevel === 15 && !saves.includes('wis')) saves.push('wis');

  const speed = c.speed + p.speed + (feat && norm(feat.name) === 'movil' ? 10 : 0);
  const ac = c.ac + (o.style === 'Defensa' ? 1 : 0);
  const info = CLASS_BY_ID.get(p.cls);
  const spellAbility = c.spellAbility && (c.spells?.length || !info?.spellAbility) ? c.spellAbility : (info?.spellAbility ?? c.spellAbility);

  let spells = c.spells;
  if (o.spells?.length || o.forget) {
    spells = (c.spells ?? []).filter((s) => s.id !== o.forget);
    const limit = preparedLimit({ ...next, abilities });
    let used = spells.filter((s) => (SPELL_BY_ID.get(s.id)?.level ?? 1) > 0 && !s.always && s.prepared !== false).length;
    for (const id of o.spells ?? []) {
      const s = SPELL_BY_ID.get(id);
      if (!s || spells.some((x) => x.id === id)) continue;
      const waits = s.level > 0 && !!info?.prepares && used >= limit;
      if (s.level > 0) used += 1;
      spells.push(waits ? { id, prepared: false } : { id });
    }
  }

  const patch: Partial<Character> = {
    level: p.level, className: p.className, maxHp: c.maxHp + hp, hp: c.hp + hp, abilities, attacks, speed, ac, skills, saveProficiencies: saves,
    ...(o.subclass?.trim() ? { subclass: next.subclass } : {}), ...(features ? { features } : {}), ...(p.slots ? { slots: p.slots } : {}), ...(spells ? { spells } : {}), ...(spellAbility ? { spellAbility } : {}),
  };
  const after = { ...c, ...patch } as Character;

  changes.push(`PG máximos: ${c.maxHp} → ${c.maxHp + hp}`);
  if (prof) changes.push(`Competencia: +${proficiencyBonus(c.level)} → +${proficiencyBonus(p.level)}`);
  if (attacks.some((a, i) => a !== c.attacks[i])) changes.push(`Ataques: ${attacks.filter((a, i) => a !== c.attacks[i]).map((a) => `${a.name} +${a.toHit}`).join(', ')}`);
  if (speed !== c.speed) changes.push(`Velocidad: ${c.speed} → ${speed} pies`);
  if (ac !== c.ac) changes.push(`CA: ${c.ac} → ${ac}`);
  const pool = new Map(resourcesOf(c).map((r) => [r.id, r.total]));
  for (const r of resourcesOf(after)) if ((pool.get(r.id) ?? 0) !== r.total) changes.push(`${r.name}: ${pool.get(r.id) ?? 0} → ${r.total}`);
  if (p.slots && p.slots.join() !== Array.from({ length: 9 }, (_, i) => c.slots?.[i] ?? 0).join()) changes.push(`Espacios de conjuro: ${p.slots.map((n, i) => (n ? `nv. ${i + 1} × ${n}` : '')).filter(Boolean).join(', ')}`);
  const [was, now] = [preparedLimit(c), preparedLimit(after)];
  if (now !== was) changes.push(`Conjuros preparados: ${was} → ${now}`);
  return { patch, changes };
}

/** Suma un número fijo a una expresión de daño: «1d8+3» → «1d8+4». */
function addFlat(dice: string, n: number): string {
  const m = /^(.*?)([+-]\d+)?$/.exec(dice.trim())!;
  if (/^\d+$/.test(m[1])) return String(Math.max(0, Number(m[1]) + n));
  const flat = Number(m[2] ?? 0) + n;
  return m[1] + (flat ? (flat > 0 ? `+${flat}` : String(flat)) : '');
}

/** Clases a las que puede sumar un nivel: las suyas primero, después las demás. */
export function classChoices(c: Character): { own: string[]; others: string[] } {
  const own = classLevels(c).map((p) => p.name);
  return { own: own.length ? own : [''], others: [...CLASSES, ...[...CLASS_BY_ID.values()].filter((x) => x.hb)].map((x) => x.id).filter((id, i, a) => !own.includes(id) && a.indexOf(id) === i) };
}
