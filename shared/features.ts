// Rasgos de clase, subclase, raza y dotes: qué cuestan, qué recurso gastan y qué efecto automático tienen.
// Los textos son resúmenes propios de las reglas de quinta edición.
import type { Ability, Character, CharFeature } from './types.ts';
import { abilityMod, proficiencyBonus } from './rules.ts';
import { CLASS_BY_ID, classLevels, levelIn, norm, raceInfo, RACES } from './classes.ts';
import type { Cost } from './turns.ts';

// ---------- Recursos ----------

export interface ResourceDef {
  id: string;
  name: string;
  rest: 'corto' | 'largo';
  max: (c: Character) => number;
  color: string;
}

const mod = (c: Character, a: Ability) => abilityMod(c.abilities[a]);
const by = (lv: number, steps: [number, number][]) => steps.reduce((n, [l, v]) => (lv >= l ? v : n), 0);
const pb = (c: Character) => proficiencyBonus(c.level);

export const RESOURCES: ResourceDef[] = [
  { id: 'ki', name: 'Ki', rest: 'corto', color: '#58b7c9', max: (c) => (levelIn(c, 'monje') >= 2 ? levelIn(c, 'monje') : 0) },
  { id: 'furia', name: 'Furia', rest: 'largo', color: '#d9532c', max: (c) => by(levelIn(c, 'barbaro'), [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6], [20, 20]]) },
  { id: 'inspiracion', name: 'Inspiración bárdica', rest: 'largo', color: '#c77dd1', max: (c) => (levelIn(c, 'bardo') ? Math.max(1, mod(c, 'cha')) : 0) },
  { id: 'canalizar', name: 'Canalizar divinidad', rest: 'corto', color: '#e8c15a', max: (c) => Math.max(by(levelIn(c, 'clerigo'), [[2, 1], [6, 2], [18, 3]]), levelIn(c, 'paladin') >= 3 ? 1 : 0) },
  { id: 'forma', name: 'Forma salvaje', rest: 'corto', color: '#7fae4a', max: (c) => (levelIn(c, 'druida') >= 2 ? 2 : 0) },
  { id: 'aliento', name: 'Nuevo aliento', rest: 'corto', color: '#6fd08c', max: (c) => (levelIn(c, 'guerrero') ? 1 : 0) },
  { id: 'oleada', name: 'Oleada de acción', rest: 'corto', color: '#e0a84f', max: (c) => by(levelIn(c, 'guerrero'), [[2, 1], [17, 2]]) },
  { id: 'indomito', name: 'Indómito', rest: 'largo', color: '#b0896a', max: (c) => by(levelIn(c, 'guerrero'), [[9, 1], [13, 2], [17, 3]]) },
  { id: 'hechiceria', name: 'Puntos de hechicería', rest: 'largo', color: '#e0608a', max: (c) => (levelIn(c, 'hechicero') >= 2 ? levelIn(c, 'hechicero') : 0) },
  { id: 'arcana', name: 'Recuperación arcana', rest: 'largo', color: '#7aa2f0', max: (c) => (levelIn(c, 'mago') ? 1 : 0) },
  { id: 'imposicion', name: 'Imposición de manos', rest: 'largo', color: '#ffe08a', max: (c) => levelIn(c, 'paladin') * 5 },
  { id: 'sentido', name: 'Sentido divino', rest: 'largo', color: '#fff0b0', max: (c) => (levelIn(c, 'paladin') ? Math.max(1, 1 + mod(c, 'cha')) : 0) },
  { id: 'genio', name: 'Destello de genio', rest: 'largo', color: '#8fd8ff', max: (c) => (levelIn(c, 'artifice') >= 7 ? Math.max(1, mod(c, 'int')) : 0) },
  { id: 'campo', name: 'Campo defensivo', rest: 'largo', color: '#9fb8ff', max: (c) => (levelIn(c, 'artifice') >= 3 && has(c, 'Campo defensivo', 'Modelos de armadura') ? pb(c) : 0) },
  { id: 'suerte', name: 'Suerte', rest: 'largo', color: '#8ff08f', max: (c) => (has(c, 'Afortunado') ? 3 : 0) },
  { id: 'repulsion', name: 'Escudo de repulsión', rest: 'largo', color: '#b9c6d8', max: (c) => (has(c, 'Escudo de repulsión') ? 4 : 0) },
  { id: 'despejamentes', name: 'Despejamentes', rest: 'largo', color: '#d8c6f0', max: (c) => (has(c, 'Despejamentes') ? 4 : 0) },
  { id: 'integridad', name: 'Integridad del cuerpo', rest: 'largo', color: '#8fe0d0', max: (c) => (has(c, 'Integridad del cuerpo') ? 1 : 0) },
  { id: 'alientoDragon', name: 'Arma de aliento', rest: 'corto', color: '#ff7a2a', max: (c) => (has(c, 'Arma de aliento') ? 1 : 0) },
  { id: 'aguante', name: 'Aguante incansable', rest: 'largo', color: '#a6c36b', max: (c) => (has(c, 'Aguante incansable') ? 1 : 0) },
  { id: 'piedra', name: 'Resistencia de la piedra', rest: 'corto', color: '#a8a29a', max: (c) => (has(c, 'Resistencia de la piedra') ? 1 : 0) },
  { id: 'manosCurativas', name: 'Manos curativas', rest: 'largo', color: '#ffe9a8', max: (c) => (has(c, 'Manos curativas') ? 1 : 0) },
  { id: 'pasoOculto', name: 'Paso oculto', rest: 'corto', color: '#cfe3d6', max: (c) => (has(c, 'Paso oculto') ? 1 : 0) },
  { id: 'felina', name: 'Agilidad felina', rest: 'corto', color: '#e6b36b', max: (c) => (has(c, 'Agilidad felina') ? 1 : 0) },
];
export const RESOURCE_BY_ID = new Map(RESOURCES.map((r) => [r.id, r]));

// ---------- Rasgos ----------

export type Effect =
  | { kind: 'cond'; condition: string; rounds?: number; who: 'yo' | 'uno' | 'varios'; range?: number }
  | { kind: 'heal'; dice: (c: Character) => string; who: 'yo' | 'uno'; range?: number }
  | { kind: 'pool'; range: number } // imposición de manos: gasta PG de la reserva
  | { kind: 'temp'; amount: (c: Character) => number }
  | { kind: 'save'; ability: Ability; dc: (c: Character) => number; condition?: string; rounds?: number; damage?: (c: Character) => string; damageType?: string; half?: boolean; fail?: string; who: 'uno' | 'varios'; range: number }
  | { kind: 'grant'; what: 'esprintar' | 'retirada' | 'esquivar' | 'esconderse' | 'accion' | 'golpes' | 'velocidad'; n?: number }
  | { kind: 'dice'; dice: (c: Character) => string; label: string };

export interface FeatureDef {
  name: string;
  alias?: string[];
  source: string; // clase, subclase, «Raza» o «Dote»
  level: number;
  text: string;
  cost?: Cost; // sin coste = pasivo
  resource?: string;
  use?: number;
  effect?: Effect;
}

type Opt = Partial<Pick<FeatureDef, 'alias' | 'cost' | 'resource' | 'use' | 'effect'>>;
const list: FeatureDef[] = [];
const F = (source: string) => (level: number, name: string, text: string, o: Opt = {}) => void list.push({ source, level, name, text, ...o });
const dcOf = (a: Ability) => (c: Character) => 8 + pb(c) + mod(c, a);
const grant = (what: Extract<Effect, { kind: 'grant' }>['what'], n?: number): Effect => ({ kind: 'grant', what, n });
const self = (condition: string, rounds?: number): Effect => ({ kind: 'cond', condition, rounds, who: 'yo' });
const A = 'accion' as const;
const B = 'adicional' as const;
const R = 'reaccion' as const;
const L = 'libre' as const;

let f = F('Artífice');
f(1, 'Arreglos mágicos', 'Das a un objeto diminuto una chispa mágica: luz, sonido, olor o mensaje.', { cost: A });
f(1, 'Lanzamiento de conjuros', 'Preparas conjuros y los lanzas con INT usando herramientas.');
f(1, 'Lanzamiento ritual', 'Lanzas como ritual los conjuros preparados que lo permitan.');
f(2, 'Imbuir objeto', 'Tras un descanso largo, vuelves mágicos algunos objetos con tus infusiones.');
f(3, 'La herramienta adecuada para la tarea', 'Creas unas herramientas de artesano en 1 hora.');
f(6, 'Pericia con herramientas', 'Doble competencia con las herramientas que dominas.');
f(7, 'Destello de genio', 'Tú o alguien a 30 pies suma tu INT a una prueba o salvación.', { cost: R, resource: 'genio', effect: { kind: 'dice', dice: (c) => String(Math.max(1, mod(c, 'int'))), label: 'suma a la tirada' } });
f(10, 'Adepto en objetos mágicos', 'Sintonizas hasta 4 objetos mágicos.');
f(11, 'Objeto de almacenar conjuros', 'Guardas en un objeto un conjuro de nivel 1 o 2 para usarlo varias veces.', { cost: A });
f(14, 'Erudito en objetos mágicos', 'Sintonizas hasta 5 e ignoras requisitos.');
f(18, 'Maestro en objetos mágicos', 'Sintonizas hasta 6 objetos.');
f(20, 'Alma de artificio', '+1 a salvaciones por objeto sintonizado; terminas una infusión para quedarte en 1 PG.', { cost: R });
f = F('Armero');
f(3, 'Armadura arcana', 'Conviertes tu armadura en un foco que no exige FUE y te cubre entero.', { cost: A });
f(3, 'Conjuros de armero', 'Siempre tienes preparados los conjuros de tu especialidad.');
f(3, 'Modelos de armadura', 'Guardián (guanteletes de trueno y campo defensivo) o infiltrado (lanzarrayos).');
f(3, 'Campo defensivo', 'PG temporales iguales a tu nivel de artífice.', { cost: B, resource: 'campo', effect: { kind: 'temp', amount: (c) => levelIn(c, 'artifice') } });
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar.');
f(9, 'Modificaciones de armadura', 'Cada pieza de tu armadura admite su propia infusión.');

f = F('Bárbaro');
f(1, 'Furia', 'Un minuto con ventaja en FUE, daño extra y resistencia a golpes, cortes y perforaciones.', { cost: B, resource: 'furia', effect: self('Furia', 10) });
f(1, 'Defensa sin armadura', 'CA 10 + DES + CON sin armadura.');
f(2, 'Ataque temerario', 'Ventaja en tus ataques de FUE este turno; a cambio, te atacan con ventaja.', { cost: L, effect: self('Temerario', 1) });
f(2, 'Sentir el peligro', 'Ventaja en salvaciones de DES contra lo que ves venir.');
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar.');
f(5, 'Movimiento rápido', '+10 pies de velocidad sin armadura pesada.');
f(7, 'Instinto feral', 'Ventaja en iniciativa.');
f(9, 'Crítico brutal', 'Un dado de daño más en los críticos (2 al 13, 3 al 17).');
f(11, 'Furia implacable', 'En furia, si caes a 0 PG superas una salvación de CON y quedas en 1.');
f(15, 'Furia persistente', 'La furia solo acaba si caes inconsciente o lo decides.');
f(18, 'Poderío indómito', 'Tus pruebas de FUE valen al menos tu puntuación.');
f(20, 'Campeón primigenio', '+4 a FUE y CON.');
f = F('Senda del berserker');
f(3, 'Frenesí', 'En furia, un ataque cuerpo a cuerpo como acción adicional cada turno; al acabar, agotamiento.', { cost: B, effect: grant('golpes', 1) });
f(6, 'Furia irreflexiva', 'En furia no te hechizan ni asustan.');
f(10, 'Presencia intimidante', 'Asustas a una criatura a 30 pies.', { cost: A, effect: { kind: 'save', ability: 'wis', dc: dcOf('cha'), condition: 'Asustado', rounds: 1, who: 'uno', range: 30 } });
f(14, 'Represalia', 'Si te dañan a 5 pies, devuelves un ataque.', { cost: R });

f = F('Bardo');
f(1, 'Inspiración bárdica', 'Un aliado a 60 pies gana un dado para sumar a una tirada.', { cost: B, resource: 'inspiracion', effect: { kind: 'cond', condition: 'Inspirado', who: 'uno', range: 60 } });
f(2, 'Aprendiz de mucho', 'Media competencia en lo que no dominas.');
f(2, 'Canción de descanso', 'Tus aliados curan un dado más en el descanso corto.');
f(3, 'Pericia', 'Doble competencia en dos habilidades.');
f(5, 'Fuente de inspiración', 'La inspiración vuelve con un descanso corto.');
f(6, 'Contraencantamiento', 'Ventaja a tus aliados contra miedo y hechizos hasta tu próximo turno.', { cost: A });
f(10, 'Secretos mágicos', 'Aprendes conjuros de cualquier clase.');
f(20, 'Inspiración superior', 'Si empiezas el combate sin inspiración, recuperas una.');
f = F('Colegio del conocimiento');
f(3, 'Palabras cortantes', 'Restas tu dado de inspiración a un ataque, prueba o daño a 60 pies.', { cost: R, resource: 'inspiracion', effect: { kind: 'dice', dice: (c) => `1d${by(c.level, [[1, 6], [5, 8], [10, 10], [15, 12]])}`, label: 'se resta a la tirada' } });
f(6, 'Secretos mágicos adicionales', 'Dos conjuros más de cualquier clase.');
f(14, 'Habilidad inigualable', 'Sumas inspiración a tus propias pruebas.', { cost: L, resource: 'inspiracion' });

f = F('Brujo');
f(1, 'Magia de pacto', 'Pocos espacios, siempre al máximo nivel, que vuelven con un descanso corto.');
f(2, 'Invocaciones sobrenaturales', 'Mejoras permanentes a tu elección.');
f(3, 'Don del pacto', 'Cadena, filo o grimorio.');
f(11, 'Arcano místico', 'Un conjuro de nivel 6 al día (luego 7, 8 y 9).');
f(20, 'Maestro sobrenatural', 'Recuperas todos los espacios de pacto una vez al día.');
f = F('El Infernal');
f(1, 'Bendición del Oscuro', 'Al abatir a un enemigo ganas PG temporales: CAR + nivel.', { cost: L, effect: { kind: 'temp', amount: (c) => Math.max(1, mod(c, 'cha') + levelIn(c, 'brujo')) } });
f(6, 'Suerte del Oscuro', '+1d10 a una prueba o salvación, una vez por descanso.', { cost: L, effect: { kind: 'dice', dice: () => '1d10', label: 'suma a la tirada' } });
f(10, 'Resiliencia infernal', 'Eliges una resistencia tras descansar.');
f(14, 'Arrojar al infierno', 'Al impactar, mandas al objetivo al infierno: 10d10 psíquico.', { cost: L, effect: { kind: 'dice', dice: () => '10d10', label: 'daño psíquico' } });

f = F('Clérigo');
f(2, 'Canalizar divinidad: Expulsar muertos vivientes', 'Los muertos vivientes a 30 pies huyen si fallan SAB.', { alias: ['Canalizar divinidad', 'Expulsar muertos vivientes'], cost: A, resource: 'canalizar', effect: { kind: 'save', ability: 'wis', dc: dcOf('wis'), condition: 'Asustado', rounds: 10, who: 'varios', range: 30 } });
f(5, 'Destruir muertos vivientes', 'Los expulsados de VD baja se destruyen.');
f(10, 'Intervención divina', 'Pides ayuda a tu dios: 1d100 igual o menor que tu nivel.', { cost: A, effect: { kind: 'dice', dice: () => '1d100', label: 'éxito si sale tu nivel o menos' } });
f = F('Dominio de la vida');
f(1, 'Discípulo de la vida', 'Tus curaciones dan 2 + nivel del conjuro de más.');
f(2, 'Canalizar divinidad: Preservar vida', 'Repartes 5 × nivel PG entre heridos a 30 pies.', { alias: ['Preservar vida'], cost: A, resource: 'canalizar', effect: { kind: 'heal', dice: (c) => String(levelIn(c, 'clerigo') * 5), who: 'uno', range: 30 } });
f(6, 'Sanador bendecido', 'Al curar a otro, tú también curas 2 + nivel del conjuro.');
f(8, 'Golpe divino', '+1d8 radiante una vez por turno con tu arma.', { cost: L, effect: { kind: 'dice', dice: (c) => (levelIn(c, 'clerigo') >= 14 ? '2d8' : '1d8'), label: 'daño radiante' } });
f(17, 'Curación suprema', 'Tus curaciones usan el máximo de los dados.');

f = F('Druida');
f(1, 'Druídico', 'Conoces el idioma secreto de los druidas.');
f(2, 'Forma salvaje', 'Te transformas en una bestia que hayas visto.', { cost: A, resource: 'forma' });
f(18, 'Cuerpo atemporal', 'Envejeces mucho más despacio.');
f(18, 'Conjuros de bestia', 'Lanzas conjuros en forma salvaje.');
f(20, 'Archidruida', 'Forma salvaje sin límite.');
f = F('Círculo de la tierra');
f(2, 'Recuperación natural', 'En un descanso corto recuperas espacios de conjuro.');
f(6, 'Paso por la tierra', 'El terreno difícil natural no te frena.');
f(10, 'Protección de la naturaleza', 'Inmune a veneno y enfermedad; elementales y hadas no te hechizan.');

f = F('Explorador');
f(1, 'Enemigo predilecto', 'Ventaja para rastrear y recordar cosas de un tipo de enemigo.');
f(1, 'Explorador nato', 'Te mueves y sobrevives mejor en un terreno elegido.');
f(2, 'Estilo de combate', 'Arquería, defensa, duelo o dos armas.');
f(3, 'Conciencia primigenia', 'Gastas un espacio para percibir criaturas en un radio de 1 milla.', { cost: A });
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar.');
f(8, 'Zancada por la tierra', 'El terreno difícil no mágico no te cuesta más.');
f(10, 'Ocultarse a plena vista', '+10 a Sigilo si te quedas quieto camuflado.');
f(14, 'Desvanecerse', 'Te escondes como acción adicional y no dejas rastro.', { cost: B, effect: grant('esconderse') });
f(18, 'Sentidos ferales', 'Peleas sin desventaja contra lo que no ves.');
f(20, 'Asesino de enemigos', 'Sumas SAB a un ataque o daño contra tu enemigo predilecto.');
f = F('Cazador');
f(3, 'Presa del cazador', 'Mata colosos: +1d8 a un enemigo ya herido, una vez por turno.', { alias: ['Asesino de colosos'], cost: L, effect: { kind: 'dice', dice: () => '1d8', label: 'daño extra' } });
f(7, 'Tácticas defensivas', 'Mejor defensa contra ataques múltiples u oportunidad.');
f(11, 'Multiataque', 'Ráfaga de flechas o torbellino contra todos los cercanos.', { cost: A });
f(15, 'Defensa superior del cazador', 'Evasión, mantenerse contra la marea o esquiva asombrosa.');

f = F('Guerrero');
f(1, 'Estilo de combate', 'Arquería, defensa, duelo, armas grandes, protección o dos armas.');
f(1, 'Nuevo aliento', 'Recuperas 1d10 + nivel de guerrero.', { alias: ['Tomar aliento', 'Segundo aliento'], cost: B, resource: 'aliento', effect: { kind: 'heal', dice: (c) => `1d10+${levelIn(c, 'guerrero')}`, who: 'yo' } });
f(2, 'Oleada de acción', 'Una acción más este turno.', { alias: ['Acción súbita'], cost: L, resource: 'oleada', effect: grant('accion') });
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar (3 al 11, 4 al 20).');
f(9, 'Indómito', 'Repites una salvación fallida.', { cost: L, resource: 'indomito' });
f = F('Campeón');
f(3, 'Crítico mejorado', 'Crítico con 19 y 20.');
f(7, 'Atleta extraordinario', 'Media competencia en FUE, DES y CON.');
f(10, 'Estilo de combate adicional', 'Otro estilo de combate.');
f(15, 'Crítico superior', 'Crítico con 18, 19 y 20.');
f(18, 'Superviviente', 'Con la mitad de los PG o menos, recuperas 5 + CON por turno.', { cost: L, effect: { kind: 'heal', dice: (c) => String(5 + Math.max(0, mod(c, 'con'))), who: 'yo' } });

f = F('Hechicero');
f(2, 'Fuente de magia', 'Cambias puntos de hechicería por espacios y al revés.', { cost: B });
f(3, 'Metamagia: Conjuro acelerado', 'Un conjuro de acción pasa a acción adicional.', { alias: ['Metamagia', 'Conjuro acelerado'], cost: L, resource: 'hechiceria', use: 2 });
f(3, 'Metamagia: Conjuro gemelo', 'Un conjuro de un objetivo afecta a dos. Cuesta su nivel.', { alias: ['Conjuro gemelo'], cost: L, resource: 'hechiceria' });
f(3, 'Metamagia: Conjuro potenciado', 'Repites hasta CAR dados de daño.', { alias: ['Conjuro potenciado'], cost: L, resource: 'hechiceria' });
f(3, 'Metamagia: Conjuro sutil', 'Sin gestos ni palabras.', { alias: ['Conjuro sutil'], cost: L, resource: 'hechiceria' });
f(20, 'Restauración hechicera', 'Recuperas 4 puntos en un descanso corto.');
f = F('Linaje dracónico');
f(1, 'Resistencia dracónica (linaje)', '+1 PG por nivel y CA 13 + DES sin armadura.');
f(6, 'Afinidad elemental', 'Sumas CAR al daño de tu elemento.');
f(14, 'Alas de dragón', 'Vuelas a tu velocidad.', { cost: B });
f(18, 'Presencia dracónica', 'Hechizas o asustas a 60 pies.', { cost: A, resource: 'hechiceria', use: 5, effect: { kind: 'save', ability: 'wis', dc: dcOf('cha'), condition: 'Asustado', rounds: 10, who: 'varios', range: 60 } });

f = F('Mago');
f(1, 'Recuperación arcana', 'Un descanso corto al día recuperas espacios por la mitad de tu nivel.', { cost: L, resource: 'arcana' });
f(18, 'Maestría con conjuros', 'Un conjuro de nivel 1 y otro de 2 sin gastar espacio.');
f(20, 'Conjuros característicos', 'Dos conjuros de nivel 3 siempre preparados y gratis una vez.');
f = F('Escuela de evocación');
f(2, 'Esculpir conjuros', 'Tus aliados se libran de tus evocaciones de área.');
f(6, 'Truco potente', 'Tus trucos hacen la mitad aunque superen la salvación.');
f(10, 'Evocación potenciada', 'Sumas INT al daño de tus evocaciones.');
f(14, 'Sobrecarga', 'Daño máximo en un conjuro de nivel 5 o menos.', { cost: L });

f = F('Monje');
f(1, 'Artes marciales', 'Golpe desarmado con DES y, tras atacar, otro como acción adicional.');
f(1, 'Defensa sin armadura', 'CA 10 + DES + SAB sin armadura ni escudo.');
f(2, 'Ki', 'Puntos iguales a tu nivel de monje que vuelven con un descanso corto.');
f(2, 'Ráfaga de golpes', 'Tras atacar, dos golpes desarmados como acción adicional.', { cost: B, resource: 'ki', effect: grant('golpes', 2) });
f(2, 'Defensa paciente', 'Esquivas como acción adicional.', { cost: B, resource: 'ki', effect: grant('esquivar') });
f(2, 'Paso del viento: Esprintar', 'Esprintas como acción adicional y saltas el doble.', { alias: ['Paso del viento'], cost: B, resource: 'ki', effect: grant('esprintar') });
f(2, 'Paso del viento: Retirarse', 'Te retiras como acción adicional y saltas el doble.', { cost: B, resource: 'ki', effect: grant('retirada') });
f(2, 'Movimiento sin armadura', 'Más velocidad sin armadura ni escudo.');
f(3, 'Desviar proyectiles', 'Reduces el daño de un proyectil en 1d10 + DES + nivel.', { cost: R, effect: { kind: 'dice', dice: (c) => `1d10+${mod(c, 'dex') + levelIn(c, 'monje')}`, label: 'daño reducido' } });
f(4, 'Caída lenta', 'Reduces el daño por caída en 5 × nivel.', { cost: R });
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar.');
f(5, 'Golpe aturdidor', 'Al impactar, el objetivo supera CON o queda aturdido hasta tu próximo turno.', { cost: L, resource: 'ki', effect: { kind: 'save', ability: 'con', dc: dcOf('wis'), condition: 'Aturdido', rounds: 1, who: 'uno', range: 5 } });
f(6, 'Impactos de ki', 'Tus golpes desarmados cuentan como mágicos.', { alias: ['Golpes potenciados con ki'] });
f(7, 'Evasión', 'Sin daño en salvaciones de DES superadas; la mitad si fallas.');
f(7, 'Quietud de la mente', 'Te quitas el miedo o el hechizo.', { cost: A });
f(10, 'Pureza de cuerpo', 'Inmune a enfermedad y veneno.');
f(13, 'Lengua del sol y la luna', 'Entiendes y te entienden en cualquier idioma.');
f(14, 'Alma de diamante', 'Competencia en todas las salvaciones; 1 ki para repetir una.', { cost: L, resource: 'ki' });
f(15, 'Cuerpo atemporal', 'No sufres la vejez ni necesitas comer.');
f(18, 'Cuerpo vacío', 'Invisible y resistente a casi todo durante 1 minuto.', { cost: A, resource: 'ki', use: 4, effect: self('Invisible', 10) });
f(20, 'Perfección del ser', 'Si empiezas el combate sin ki, recuperas 4.');
f = F('Camino de la mano abierta');
f(3, 'Técnica de la mano abierta: Derribar', 'Tras un golpe de la ráfaga: DES o queda derribado.', { alias: ['Técnica de la mano abierta'], cost: L, effect: { kind: 'save', ability: 'dex', dc: dcOf('wis'), condition: 'Derribado', who: 'uno', range: 5 } });
f(3, 'Técnica de la mano abierta: Empujar', 'Tras un golpe de la ráfaga: FUE o lo alejas 15 pies.', { cost: L, effect: { kind: 'save', ability: 'str', dc: dcOf('wis'), fail: 'empujado 15 pies', who: 'uno', range: 5 } });
f(6, 'Integridad del cuerpo', 'Recuperas el triple de tu nivel de monje en PG.', { cost: A, resource: 'integridad', effect: { kind: 'heal', dice: (c) => String(levelIn(c, 'monje') * 3), who: 'yo' } });
f(11, 'Tranquilidad', 'Efecto de santuario tras el descanso largo.');
f(17, 'Palma vibrante', 'Dejas vibraciones mortales: CON o 0 PG; si la supera, 10d10 necrótico.', { cost: A, resource: 'ki', use: 3, effect: { kind: 'save', ability: 'con', dc: dcOf('wis'), damage: () => '10d10', damageType: 'necrótico', fail: 'cae a 0 PG', who: 'uno', range: 5 } });

f = F('Paladín');
f(1, 'Sentido divino', 'Percibes celestiales, infernales y muertos vivientes a 60 pies.', { cost: A, resource: 'sentido' });
f(1, 'Imposición de manos', 'Curas PG de tu reserva (5 × nivel) a quien toques.', { cost: A, resource: 'imposicion', effect: { kind: 'pool', range: 5 } });
f(2, 'Estilo de combate', 'Defensa, duelo, armas grandes o protección.');
f(2, 'Castigo divino', 'Al impactar, gastas un espacio: 2d8 radiante (+1d8 por nivel).', { cost: L, effect: { kind: 'dice', dice: () => '2d8', label: 'daño radiante (marca el espacio gastado)' } });
f(3, 'Salud divina', 'Inmune a enfermedades.');
f(5, 'Ataque adicional', 'Dos ataques con la acción de atacar.');
f(6, 'Aura de protección', 'Tú y tus aliados a 10 pies sumáis CAR a las salvaciones.');
f(10, 'Aura de coraje', 'Tú y tus aliados a 10 pies no podéis ser asustados.');
f(11, 'Castigo divino mejorado', '+1d8 radiante en cada golpe cuerpo a cuerpo.');
f(14, 'Toque purificador', 'Terminas un conjuro sobre quien toques.', { cost: A });
f = F('Juramento de devoción');
f(3, 'Canalizar divinidad: Arma sagrada', 'Sumas CAR a tus ataques durante 1 minuto.', { alias: ['Arma sagrada'], cost: A, resource: 'canalizar' });
f(3, 'Canalizar divinidad: Expulsar lo impío', 'Infernales y muertos vivientes a 30 pies huyen si fallan SAB.', { alias: ['Expulsar lo impío'], cost: A, resource: 'canalizar', effect: { kind: 'save', ability: 'wis', dc: dcOf('cha'), condition: 'Asustado', rounds: 10, who: 'varios', range: 30 } });
f(7, 'Aura de devoción', 'Tú y tus aliados a 10 pies no podéis ser hechizados.');
f(15, 'Pureza de espíritu', 'Siempre bajo protección contra el bien y el mal.');
f(20, 'Aureola sagrada', 'Luz que daña a tus enemigos durante 1 minuto.', { cost: A });

f = F('Pícaro');
f(1, 'Ataque furtivo', 'Una vez por turno, daño extra con ventaja o un aliado pegado al objetivo.', { cost: L, effect: { kind: 'dice', dice: (c) => `${Math.ceil(Math.max(1, levelIn(c, 'picaro')) / 2)}d6`, label: 'daño furtivo' } });
f(1, 'Pericia', 'Doble competencia en dos habilidades.');
f(1, 'Jerga de ladrones', 'Mensajes ocultos en una charla normal.');
f(2, 'Acción astuta: Esprintar', 'Esprintas como acción adicional.', { alias: ['Acción astuta'], cost: B, effect: grant('esprintar') });
f(2, 'Acción astuta: Retirarse', 'Te retiras como acción adicional.', { cost: B, effect: grant('retirada') });
f(2, 'Acción astuta: Esconderse', 'Te escondes como acción adicional.', { cost: B, effect: grant('esconderse') });
f(5, 'Esquiva asombrosa', 'Reduces a la mitad el daño de un ataque que veas.', { cost: R });
f(7, 'Evasión', 'Sin daño en salvaciones de DES superadas; la mitad si fallas.');
f(11, 'Talento fiable', 'Los 9 o menos cuentan como 10 en lo que dominas.');
f(14, 'Sentido ciego', 'Notas a los invisibles a 10 pies.');
f(15, 'Mente escurridiza', 'Competencia en salvaciones de SAB.');
f(18, 'Elusivo', 'Nadie tiene ventaja contra ti.');
f(20, 'Golpe de suerte', 'Conviertes un fallo en impacto.', { cost: L });
f = F('Ladrón');
f(3, 'Manos rápidas', 'Juego de manos, trampas u objetos como acción adicional.', { cost: B });
f(3, 'Balconero', 'Trepas sin coste y saltas más.');
f(9, 'Sigilo supremo', 'Ventaja en Sigilo a media velocidad.');
f(13, 'Usar objeto mágico', 'Ignoras requisitos de objetos mágicos.');
f(17, 'Reflejos de ladrón', 'Dos turnos en la primera ronda.');

f = F('Infusión');
f(2, 'Arma mejorada', '+1 a ataque y daño (+2 al 10).');
f(2, 'Defensa mejorada', '+1 CA (+2 al 10).');
f(6, 'Armadura resistente', 'Resistencia a un tipo de daño a tu elección.');
f(6, 'Escudo de repulsión', '+1 CA; si te golpean cuerpo a cuerpo, empujas 15 pies.', { cost: R, resource: 'repulsion' });
f(2, 'Despejamentes', 'Conviertes en éxito una salvación de concentración fallida.', { cost: R, resource: 'despejamentes' });

f = F('Raza');
f(1, 'Arma de aliento', 'Cono de 15 pies o línea de 30 con el daño de tu linaje.', { cost: A, resource: 'alientoDragon', effect: { kind: 'save', ability: 'dex', dc: dcOf('con'), damage: (c) => `${by(c.level, [[1, 2], [6, 3], [11, 4], [16, 5]])}d6`, damageType: 'de tu linaje', half: true, who: 'varios', range: 30 } });
f(1, 'Aguante incansable', 'Al caer a 0 PG te quedas en 1.', { cost: L, resource: 'aguante', effect: { kind: 'heal', dice: () => '1', who: 'yo' } });
f(1, 'Resistencia de la piedra', 'Reduces el daño en 1d12 + CON.', { cost: R, resource: 'piedra', effect: { kind: 'dice', dice: (c) => `1d12+${mod(c, 'con')}`, label: 'daño reducido' } });
f(1, 'Manos curativas', 'Curas tantos PG como tu nivel.', { cost: A, resource: 'manosCurativas', effect: { kind: 'heal', dice: (c) => String(c.level), who: 'uno', range: 5 } });
f(1, 'Paso oculto', 'Invisible hasta tu próximo turno.', { cost: B, resource: 'pasoOculto', effect: self('Invisible', 1) });
f(1, 'Agilidad felina', 'Duplicas tu velocidad este turno.', { cost: L, resource: 'felina', effect: grant('velocidad') });
f(1, 'Escapada ágil', 'Te retiras como acción adicional.', { cost: B, effect: grant('retirada') });
f(1, 'Agresivo', 'Te mueves tu velocidad hacia un enemigo.', { cost: B, effect: grant('esprintar') });
for (const r of RACES) for (const [name, text] of r.traits) if (!list.some((x) => x.source === 'Raza' && x.name === name)) f(1, name, text);

f = F('Dote');
f(1, 'Afortunado', 'Tres puntos de suerte: tiras otro d20 en un ataque, prueba o salvación, o contra quien te ataca.', { cost: L, resource: 'suerte', effect: { kind: 'dice', dice: () => '1d20', label: 'd20 de suerte' } });
f(1, 'Centinela', 'Tus ataques de oportunidad paran en seco y alcanzan aunque se retiren.');
f(1, 'Alerta', '+5 a iniciativa; no te sorprenden.');
f(1, 'Atleta', 'Te levantas con 5 pies y trepas sin coste.');
f(1, 'Atacante salvaje', 'Una vez por turno repites el daño del arma.');
f(1, 'Combatiente con dos armas', '+1 CA y armas no ligeras en cada mano.');
f(1, 'Conjurador de guerra', 'Ventaja en concentración; conjuros como ataque de oportunidad.');
f(1, 'Duelista defensivo', 'Sumas tu competencia a la CA contra un golpe.', { cost: R });
f(1, 'Duro', '+2 PG por nivel.');
f(1, 'Experto en ballestas', 'Sin desventaja a quemarropa; ataque adicional con ballesta de mano.', { cost: B, effect: grant('golpes', 1) });
f(1, 'Francotirador', '-5 al ataque para +10 al daño; ignoras cobertura y alcance largo.');
f(1, 'Iniciado en la magia', 'Dos trucos y un conjuro de nivel 1 al día.');
f(1, 'Líder inspirador', 'Das PG temporales a seis aliados: nivel + CAR.');
f(1, 'Luchador de taberna', 'Competencia con armas improvisadas; agarras como acción adicional.', { cost: B });
f(1, 'Maestro en armas de asta', 'Golpe con la culata como acción adicional; oportunidad al entrar en tu alcance.', { cost: B, effect: grant('golpes', 1) });
f(1, 'Maestro en armas grandes', '-5 al ataque para +10 al daño; golpe adicional tras crítico o muerte.', { cost: B, effect: grant('golpes', 1) });
f(1, 'Maestro en armadura pesada', '-3 al daño no mágico de golpes, cortes y perforaciones.');
f(1, 'Maestro en escudos', 'Empujas como acción adicional tras atacar.', { cost: B });
f(1, 'Mente aguda', 'Siempre sabes la hora y el norte; memoria perfecta de un mes.');
f(1, 'Móvil', '+10 pies; quien ataques no te hace oportunidad.');
f(1, 'Observador', '+5 a Percepción e Investigación pasivas.');
f(1, 'Resistente', 'Competencia en las salvaciones de una característica.');
f(1, 'Sanador', 'Curas 1d6 + 4 + dados de golpe con un kit.', { cost: A, effect: { kind: 'heal', dice: () => '1d6+4', who: 'uno', range: 5 } });
f(1, 'Tirador certero', 'Sumas precisión a distancia a costa de calma.');

export const FEATURES = list;
/** Subclases con rasgos propios en la biblioteca. */
export const SUBCLASSES: Record<string, string[]> = {
  artifice: ['Armero'], barbaro: ['Senda del berserker'], bardo: ['Colegio del conocimiento'], brujo: ['El Infernal'], clerigo: ['Dominio de la vida'],
  druida: ['Círculo de la tierra'], explorador: ['Cazador'], guerrero: ['Campeón'], hechicero: ['Linaje dracónico'], mago: ['Escuela de evocación'],
  monje: ['Camino de la mano abierta'], paladin: ['Juramento de devoción'], picaro: ['Ladrón'],
};

/** Rasgos que da la biblioteca con ese nombre (uno importado puede abrirse en varios, p. ej. «Acción astuta»). */
export function matchFeatures(name: string): FeatureDef[] {
  const n = norm(name);
  const exact = list.filter((x) => norm(x.name) === n);
  if (exact.length) return exact;
  return list.filter((x) => x.alias?.some((a) => norm(a) === n) || norm(x.name).startsWith(`${n}:`)).filter((x, _, a) => x.source === a[0].source);
}

/** Rasgo listo para usar: datos de la ficha más reglas de la biblioteca. */
export interface Feature extends FeatureDef {
  id: string;
  auto?: boolean;
}

const guessCost = (text: string): Cost | undefined =>
  /acci[oó]n adicional/i.test(text) ? 'adicional' : /reacci[oó]n/i.test(text) ? 'reaccion' : /(como|usar?|utilizar|con) (una |tu |la )?acci[oó]n\b/i.test(text) ? 'accion' : undefined;

/** Rasgos que le tocan por clase, subclase, nivel y raza. */
export function autoFeatures(c: Character): CharFeature[] {
  const out: CharFeature[] = [];
  const race = raceInfo(c.race);
  if (race?.hb) {
    for (const [name, text] of race.traits) {
      const t = race.hbTraits?.find((x) => x.name === name);
      out.push({ name, source: race.name, text, uses: t?.uses, rest: t?.rest });
    }
  } else if (race) for (const [name] of race.traits) out.push({ name, source: race.name });
  for (const { name: cls, level } of classLevels(c)) {
    const info = CLASS_BY_ID.get(cls);
    if (info?.hb) {
      for (const f of info.features ?? []) if ((f.level ?? 1) <= level) out.push({ name: f.name, source: info.name, text: f.text, uses: f.uses, rest: f.rest });
      continue;
    }
    const subs = (c.subclass ?? '').split('/').map(norm);
    for (const d of list) {
      const own = norm(d.source) === cls || (subs.includes(norm(d.source)) && SUBCLASSES[cls]?.some((s) => norm(s) === norm(d.source)));
      if (own && d.level <= level) out.push({ name: d.name, source: d.source });
    }
  }
  return out;
}

export function featuresOf(c: Character): Feature[] {
  const raw = c.features ?? autoFeatures(c);
  const out: Feature[] = [];
  for (const r of raw) {
    const defs = matchFeatures(r.name);
    const own = r.source ? defs.filter((d) => norm(d.source) === norm(r.source!)) : [];
    const use = own.length ? own : defs.filter((d) => norm(d.name) !== norm(defs[0].name) || d === defs[0]);
    const text = ('text' in r && (r as { text?: string }).text) || '';
    if (use.length) for (const d of use) out.push({ ...d, text: text || d.text, source: r.source ?? d.source, id: norm(d.name) });
    else if (r.uses) out.push({ id: norm(r.name), name: r.name, source: r.source ?? '', level: 1, text, cost: guessCost(text) ?? 'libre', resource: hbRes(r.name) });
    else out.push({ id: norm(r.name), name: r.name, source: r.source ?? '', level: 1, text, cost: guessCost(text) });
  }
  // «Modelos de armadura» trae el campo defensivo aunque la ficha no lo nombre
  if (out.some((x) => x.id === 'modelos de armadura') && !out.some((x) => x.id === 'campo defensivo')) {
    const d = list.find((x) => x.name === 'Campo defensivo')!;
    out.push({ ...d, id: norm(d.name) });
  }
  return out.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
}

function has(c: Character, ...names: string[]) {
  const mine = new Set((c.features ?? autoFeatures(c)).map((x) => norm(x.name)));
  return names.some((n) => mine.has(norm(n)));
}

export interface ResourceState extends ResourceDef {
  total: number;
  used: number;
  left: number;
}
const hbRes = (name: string) => `hb:${norm(name)}`;
export function resourcesOf(c: Character): ResourceState[] {
  // Rasgos homebrew con usos por descanso
  const own: ResourceDef[] = (c.features ?? autoFeatures(c))
    .filter((f) => f.uses && !matchFeatures(f.name).length)
    .map((f) => ({ id: hbRes(f.name), name: f.name, rest: f.rest ?? 'largo', max: () => f.uses!, color: '#c9a0ff' }));
  return [...RESOURCES, ...own].map((r) => {
    const total = r.max(c);
    const used = Math.max(0, Math.min(total, c.resUsed?.[r.id] ?? 0));
    return { ...r, total, used, left: total - used };
  }).filter((r) => r.total > 0);
}

/** Rasgos que la mesa ofrece sola en su momento. */
export const PROMPTED_FEATURES = ['esquiva asombrosa', 'desviar proyectiles', 'resistencia de la piedra', 'duelista defensivo', 'represalia', 'escudo de repulsion', 'despejamentes', 'castigo divino', 'golpe divino', 'presa del cazador', 'aguante incansable', 'indomito', 'superviviente'];
