// Conjuros que se pueden lanzar desde la barra: datos de juego para tirar, aplicar y dibujar cada uno.
// Los textos son resúmenes propios de las reglas de quinta edición.
import type { Ability, Character, CharSpell } from './types.ts';
import { abilityMod, proficiencyBonus } from './rules.ts';
import { moreSpells } from './spellsMore.ts';

export interface Spell {
  id: string;
  name: string;
  level: number; // 0 = truco
  time: 'Acción' | 'Adicional' | 'Reacción' | '1 minuto';
  range: number; // pies; 0 = personal
  text: string;
  target: 'self' | 'one' | 'many';
  max?: number; // objetivos como máximo en 'many'
  maxUp?: number; // objetivos extra por nivel de espacio superior
  attack?: boolean; // tirada de ataque de conjuro
  save?: Ability;
  /** Qué pasa con el daño si el objetivo supera la salvación. */
  onSave?: 'mitad' | 'nada' | 'igual';
  fail?: string; // efecto añadido si falla
  damage?: string; // dados base, p. ej. "3d8"
  damageType?: string;
  up?: number; // dados extra por nivel de espacio superior
  darts?: number; // proyectil mágico: dardos que se reparten
  heal?: boolean; // `damage` cura y suma el modificador
  aid?: number; // sube PG máximos y actuales
  condition?: string; // estado que recibe el objetivo
  rounds?: number;
  concentration?: boolean;
  radius?: number; // pies, para dibujar el área
  // ---------- Lo que sigue después de lanzarlo ----------
  zone?: ZoneRule;
  use?: UseRule;
  again?: boolean; // repite la salvación al final de cada turno
  mark?: string; // dado extra de daño contra quien quedó marcado
  summon?: SummonOption[];
  calm?: boolean; // lo invocado no puede atacar
  teleport?: boolean; // el lanzador aparece en el punto elegido
  pool?: string; // duerme criaturas hasta agotar estos PG
  drain?: boolean; // cura la mitad del daño
  noReact?: boolean; // quien lo recibe pierde la reacción
  cures?: string[]; // estados que quita
  special?: 'contrahechizo' | 'disipar' | 'revivir' | 'estabilizar';
  temp?: string; // PG temporales que da
  tempUp?: number; // y cuántos más por nivel superior
  thorns?: string; // daño que recibe quien lo golpea cuerpo a cuerpo
  thornsUp?: number;
  hurtDie?: string; // dado que usa si el objetivo ya está herido
  hitSave?: Ability; // tras impactar, salvación para librarse del estado
  smite?: { save?: Ability; condition?: string; rounds?: number; again?: boolean; any?: boolean; limit?: number }; // se descarga en el próximo golpe
  burns?: string; // daño cada vez que repite la salvación y falla
  limit?: number; // solo afecta a quien tenga estos PG o menos
  kills?: boolean;
  plain?: boolean; // la curación no suma el modificador
  unseen?: boolean; // se puede aparecer donde no se ve
  fx: 'proyectil' | 'onda' | 'aura';
  color: string;
}

/** Cuándo afecta una zona: al aparecer, al entrar, al empezar o terminar el turno dentro, o por cada casilla andada. */
export type ZoneMoment = 'lanzar' | 'entrar' | 'inicio' | 'fin' | 'paso';
export interface ZoneRule {
  on: ZoneMoment[];
  follow?: boolean; // aura alrededor del lanzador
  foes?: boolean; // los aliados se salvan, salvo que se los incluya
  hard?: boolean; // terreno difícil (o media velocidad): cada pie cuesta dos
  dark?: boolean;
  silent?: boolean;
  stun?: boolean; // quien falla pierde su acción
}
/** Cómo se vuelve a usar en turnos siguientes. */
export interface UseRule {
  cost: 'accion' | 'adicional';
  kind: 'repetir' | 'mover' | 'marcar' | 'esprintar';
  range: number;
  same?: boolean; // solo sobre el mismo objetivo
  sure?: boolean; // la repetición no tira para impactar
  label: string;
}
export interface SummonOption {
  monster: string;
  n: number;
  label: string;
}

export const SPELLS: Spell[] = [
  // ---------- Trucos ----------
  { id: 'descarga-fuego', name: 'Descarga de fuego', level: 0, time: 'Acción', range: 120, target: 'one', attack: true, damage: '1d10', damageType: 'fuego', fx: 'proyectil', color: '#ff7a2a', text: 'Un rayo de fuego. El daño crece con el nivel del personaje.' },
  { id: 'contacto-electrizante', name: 'Contacto electrizante', level: 0, time: 'Acción', range: 5, target: 'one', attack: true, damage: '1d8', damageType: 'relámpago', fx: 'proyectil', color: '#7fc4ff', fail: 'no puede usar reacciones hasta su próximo turno', text: 'Ventaja si el objetivo lleva armadura metálica. Le quita las reacciones.' },
  { id: 'guia', name: 'Guía', level: 0, time: 'Acción', range: 5, target: 'one', concentration: true, fx: 'aura', color: '#ffe08a', text: 'El objetivo suma 1d4 a una prueba de característica.' },
  { id: 'reparar', name: 'Reparar', level: 0, time: '1 minuto', range: 5, target: 'self', fx: 'aura', color: '#d9c7a0', text: 'Repara una rotura pequeña de un objeto.' },
  { id: 'prestidigitacion', name: 'Prestidigitación', level: 0, time: 'Acción', range: 10, target: 'self', fx: 'aura', color: '#c79bff', text: 'Un truco menor: chispas, limpiar, calentar, un símbolo…' },
  // ---------- Nivel 1 ----------
  { id: 'absorber-elementos', name: 'Absorber elementos', level: 1, time: 'Reacción', range: 0, target: 'self', fx: 'aura', color: '#8fe0d0', text: 'Resistencia al daño elemental recibido hasta tu próximo turno; tu siguiente golpe cuerpo a cuerpo suma 1d6 de ese tipo por nivel de espacio.' },
  { id: 'curar-heridas', name: 'Curar heridas', level: 1, time: 'Acción', range: 5, target: 'one', heal: true, damage: '1d8', up: 1, fx: 'aura', color: '#8ff08f', text: 'Recupera 1d8 + tu modificador, y 1d8 más por nivel superior.' },
  { id: 'disfrazarse', name: 'Disfrazarse', level: 1, time: 'Acción', range: 0, target: 'self', fx: 'aura', color: '#c79bff', text: 'Cambias tu aspecto durante 1 hora.' },
  { id: 'fuego-feerico', name: 'Fuego feérico', level: 1, time: 'Acción', range: 60, target: 'many', save: 'dex', onSave: 'nada', condition: 'Iluminado', rounds: 10, concentration: true, radius: 10, fx: 'onda', color: '#b98cff', text: 'Cubo de 20 pies. Quien falla queda iluminado: los ataques contra él tienen ventaja.' },
  { id: 'grasa', name: 'Grasa', level: 1, time: 'Acción', range: 60, target: 'many', save: 'dex', onSave: 'nada', condition: 'Derribado', radius: 5, fx: 'onda', color: '#9a8a5a', text: 'Cuadrado de 10 pies de terreno difícil. Quien falla cae derribado.' },
  { id: 'ola-atronadora', name: 'Ola atronadora', level: 1, time: 'Acción', range: 15, target: 'many', save: 'con', onSave: 'mitad', fail: 'empujado 10 pies', damage: '2d8', damageType: 'trueno', up: 1, radius: 15, fx: 'onda', color: '#9fd4ff', text: 'Cubo de 15 pies pegado a ti. Daño y empuje de 10 pies a quien falla; la mitad si la supera.' },
  { id: 'proyectil-magico', name: 'Proyectil mágico', level: 1, time: 'Acción', range: 120, target: 'many', max: 3, maxUp: 1, darts: 3, damage: '1d4+1', damageType: 'fuerza', fx: 'proyectil', color: '#b79bff', text: 'Tres dardos que nunca fallan (uno más por nivel superior). Se reparten entre los objetivos.' },
  { id: 'santuario', name: 'Santuario', level: 1, time: 'Adicional', range: 30, target: 'one', condition: 'Santuario', rounds: 10, fx: 'aura', color: '#fff0b0', text: 'Quien ataque al protegido debe superar antes una salvación de Sab. Termina si el protegido ataca.' },
  // ---------- Nivel 2 ----------
  { id: 'agrandar-reducir', name: 'Agrandar/Reducir', level: 2, time: 'Acción', range: 30, target: 'one', concentration: true, fx: 'aura', color: '#ffb36b', text: 'Cambia el tamaño del objetivo: ±1d4 al daño de sus armas. Con para resistirse.' },
  { id: 'arma-magica', name: 'Arma mágica', level: 2, time: 'Adicional', range: 5, target: 'one', concentration: true, fx: 'aura', color: '#9fb8ff', text: 'Un arma no mágica gana +1 a ataque y daño.' },
  { id: 'auxilio', name: 'Auxilio', level: 2, time: 'Acción', range: 30, target: 'many', max: 3, aid: 5, fx: 'aura', color: '#8ff08f', text: 'Hasta tres criaturas ganan 5 PG máximos y actuales (5 más por nivel superior) durante 8 horas.' },
  { id: 'calentar-metal', name: 'Calentar metal', level: 2, time: 'Acción', range: 60, target: 'one', save: 'con', onSave: 'igual', fail: 'suelta el objeto', damage: '2d8', damageType: 'fuego', up: 1, concentration: true, fx: 'proyectil', color: '#ff5a1f', text: 'El metal que lleva el objetivo quema. Puedes repetir el daño como acción adicional en tus turnos.' },
  { id: 'contorno-borroso', name: 'Contorno borroso', level: 2, time: 'Acción', range: 0, target: 'self', condition: 'Borroso', rounds: 10, concentration: true, fx: 'aura', color: '#a9b8d8', text: 'Los ataques contra ti tienen desventaja.' },
  { id: 'hacer-anicos', name: 'Hacer añicos', level: 2, time: 'Acción', range: 60, target: 'many', save: 'con', onSave: 'mitad', damage: '3d8', damageType: 'trueno', up: 1, radius: 10, fx: 'onda', color: '#8fd8ff', text: 'Estruendo en un radio de 10 pies. La mitad del daño si superan la salvación.' },
  { id: 'imagen-multiple', name: 'Imagen múltiple', level: 2, time: 'Acción', range: 0, target: 'self', condition: 'Imagen múltiple', rounds: 10, fx: 'aura', color: '#c0a8ff', text: 'Tres duplicados tuyos que pueden recibir los golpes en tu lugar.' },
  { id: 'invisibilidad', name: 'Invisibilidad', level: 2, time: 'Acción', range: 5, target: 'many', max: 1, maxUp: 1, condition: 'Invisible', concentration: true, fx: 'aura', color: '#d8e8f0', text: 'El objetivo es invisible hasta que ataque o lance un conjuro.' },
  { id: 'potenciar-caracteristica', name: 'Potenciar característica', level: 2, time: 'Acción', range: 5, target: 'many', max: 1, maxUp: 1, concentration: true, fx: 'aura', color: '#ffd36b', text: 'Ventaja en las pruebas de una característica a tu elección.' },
  { id: 'telarana', name: 'Telaraña', level: 2, time: 'Acción', range: 60, target: 'many', save: 'dex', onSave: 'nada', condition: 'Apresado', concentration: true, radius: 10, fx: 'onda', color: '#f0f0f0', text: 'Cubo de 20 pies de telarañas: terreno difícil y quien falla queda apresado.' },
  { id: 'vortice-deformador', name: 'Vórtice deformador', level: 2, time: 'Acción', range: 90, target: 'one', save: 'con', onSave: 'nada', fail: 'teletransportado (mueve su ficha)', fx: 'proyectil', color: '#a06bff', text: 'Quien falla aparece en otro espacio libre dentro del alcance.' },
];

const WHO = { uno: 'one', varios: 'many', yo: 'self' } as const;
const S = (id: string, name: string, level: number, time: Spell['time'], range: number, who: keyof typeof WHO, fx: Spell['fx'], color: string, text: string, extra: Partial<Spell> = {}) => {
  SPELLS.push({ id, name, level, time, range, target: WHO[who], fx, color, text, ...extra });
};
const hit = (damage: string, damageType: string, up = 0, more: Partial<Spell> = {}): Partial<Spell> => ({ attack: true, damage, damageType, up, ...more });
const save = (ability: Ability, onSave: 'mitad' | 'nada', more: Partial<Spell> = {}): Partial<Spell> => ({ save: ability, onSave, ...more });

// ---------- Más trucos ----------
S('descarga-sobrenatural', 'Descarga sobrenatural', 0, 'Acción', 120, 'uno', 'proyectil', '#b05cff', 'Rayo de energía. Al subir de nivel lanzas más rayos (aquí van juntos en una tirada).', hit('1d10', 'fuerza'));
S('rayo-de-escarcha', 'Rayo de escarcha', 0, 'Acción', 60, 'uno', 'proyectil', '#9fe4ff', 'Frío que además quita 10 pies de velocidad hasta tu próximo turno.', hit('1d8', 'frío', 0, { fail: '-10 pies de velocidad' }));
S('toque-helado', 'Toque helado', 0, 'Acción', 120, 'uno', 'proyectil', '#8fd0b8', 'Mano espectral: el objetivo no recupera PG hasta tu próximo turno.', hit('1d8', 'necrótico', 0, { fail: 'no puede curarse' }));
S('latigo-de-espinas', 'Látigo de espinas', 0, 'Acción', 30, 'uno', 'proyectil', '#7fae4a', 'Enredadera que atrae 10 pies a quien golpea.', hit('1d6', 'perforante', 0, { fail: 'atraído 10 pies' }));
S('producir-llama', 'Producir llama', 0, 'Acción', 30, 'uno', 'proyectil', '#ff9a3a', 'Una llama en tu mano que puedes arrojar.', hit('1d8', 'fuego'));
S('llama-sagrada', 'Llama sagrada', 0, 'Acción', 60, 'uno', 'onda', '#ffe890', 'Luz que cae sobre el objetivo; ignora la cobertura.', save('dex', 'nada', { damage: '1d8', damageType: 'radiante' }));
S('burla-cruel', 'Burla cruel', 0, 'Acción', 60, 'uno', 'proyectil', '#d77bff', 'Insulto mágico que distrae.', save('wis', 'nada', { damage: '1d4', damageType: 'psíquico', fail: 'desventaja en su próximo ataque' }));
S('rociada-venenosa', 'Rociada venenosa', 0, 'Acción', 10, 'uno', 'proyectil', '#8fce3a', 'Nube tóxica en la cara.', save('con', 'nada', { damage: '1d12', damageType: 'veneno' }));
S('salpicadura-acida', 'Salpicadura ácida', 0, 'Acción', 60, 'varios', 'proyectil', '#b8e03a', 'Burbuja de ácido para uno o dos objetivos juntos.', save('dex', 'nada', { max: 2, damage: '1d6', damageType: 'ácido' }));
S('luz', 'Luz', 0, 'Acción', 5, 'yo', 'aura', '#fff3c0', 'Un objeto alumbra 20 pies durante 1 hora.');
S('mano-de-mago', 'Mano de mago', 0, 'Acción', 30, 'yo', 'aura', '#b9c6ff', 'Mano espectral que mueve objetos de hasta 5 kg.');
S('ilusion-menor', 'Ilusión menor', 0, 'Acción', 30, 'yo', 'aura', '#c79bff', 'Un sonido o una imagen pequeña durante 1 minuto.');
S('taumaturgia', 'Taumaturgia', 0, 'Acción', 30, 'yo', 'aura', '#ffd98a', 'Un portento menor: voz atronadora, llamas, temblores.');
S('resistencia', 'Resistencia', 0, 'Acción', 5, 'uno', 'aura', '#c9d7e6', 'El objetivo suma 1d4 a una salvación.', { concentration: true });
S('estabilizar', 'Estabilizar', 0, 'Acción', 5, 'uno', 'aura', '#d8f0d0', 'Una criatura a 0 PG queda estable.');
// ---------- Más de nivel 1 ----------
S('escudo', 'Escudo', 1, 'Reacción', 0, 'yo', 'aura', '#8fb8ff', '+5 CA hasta tu próximo turno, también contra el golpe que lo dispara.', { condition: 'Escudo', rounds: 1 });
S('armadura-de-mago', 'Armadura de mago', 1, 'Acción', 5, 'uno', 'aura', '#a9c4ff', 'CA 13 + DES sin armadura durante 8 horas.');
S('palabra-de-curacion', 'Palabra de curación', 1, 'Adicional', 60, 'uno', 'aura', '#8ff08f', 'Cura 1d4 + modificador a distancia.', { heal: true, damage: '1d4', up: 1 });
S('bendecir', 'Bendecir', 1, 'Acción', 30, 'varios', 'aura', '#ffe08a', 'Hasta tres criaturas suman 1d4 a ataques y salvaciones.', { max: 3, maxUp: 1, condition: 'Bendecido', rounds: 10, concentration: true });
S('perdicion', 'Perdición', 1, 'Acción', 30, 'varios', 'aura', '#a05a6a', 'Hasta tres criaturas restan 1d4 a ataques y salvaciones.', save('cha', 'nada', { max: 3, maxUp: 1, condition: 'Perdición', rounds: 10, concentration: true }));
S('manos-ardientes', 'Manos ardientes', 1, 'Acción', 15, 'varios', 'onda', '#ff7a2a', 'Cono de fuego de 15 pies.', save('dex', 'mitad', { damage: '3d6', damageType: 'fuego', up: 1 }));
S('saeta-guia', 'Saeta guía', 1, 'Acción', 120, 'uno', 'proyectil', '#fff0a0', 'Rayo de luz: el próximo ataque contra el objetivo tiene ventaja.', hit('4d6', 'radiante', 1, { condition: 'Iluminado', rounds: 1 }));
S('infligir-heridas', 'Infligir heridas', 1, 'Acción', 5, 'uno', 'proyectil', '#7a4a8a', 'Toque de muerte.', hit('3d10', 'necrótico', 1));
S('orbe-cromatico', 'Orbe cromático', 1, 'Acción', 90, 'uno', 'proyectil', '#ffb04a', 'Esfera del elemento que elijas.', hit('3d8', 'elemental', 1));
S('dormir', 'Dormir', 1, 'Acción', 90, 'varios', 'onda', '#b9a8ff', 'Duerme a las criaturas con menos PG hasta agotar 5d8: tira los dados y marca «Inconsciente» a quien alcance.', { radius: 20 });
S('hechizar-persona', 'Hechizar persona', 1, 'Acción', 30, 'varios', 'aura', '#ff9ac0', 'Un humanoide te considera amigo durante 1 hora.', save('wis', 'nada', { max: 1, maxUp: 1, condition: 'Hechizado' }));
S('maleficio', 'Maleficio', 1, 'Adicional', 90, 'uno', 'aura', '#8a4ac0', '+1d6 necrótico en cada ataque tuyo contra el objetivo.', { condition: 'Marcado', concentration: true });
S('marca-del-cazador', 'Marca del cazador', 1, 'Adicional', 90, 'uno', 'aura', '#c08a3a', '+1d6 en cada golpe de arma contra el objetivo.', { condition: 'Marcado', concentration: true });
S('reprension-infernal', 'Reprensión infernal', 1, 'Reacción', 60, 'uno', 'proyectil', '#ff4a2a', 'Quien te daña arde.', save('dex', 'mitad', { damage: '2d10', damageType: 'fuego', up: 1 }));
S('heroismo', 'Heroísmo', 1, 'Acción', 5, 'varios', 'aura', '#ffcf6a', 'Inmune al miedo y PG temporales cada turno.', { max: 1, maxUp: 1, concentration: true });
S('enredar', 'Enredar', 1, 'Acción', 90, 'varios', 'onda', '#6a9a3a', 'Plantas que apresan en un cuadrado de 20 pies.', save('str', 'nada', { condition: 'Apresado', radius: 10, concentration: true }));
S('retirada-expeditiva', 'Retirada expeditiva', 1, 'Adicional', 0, 'yo', 'aura', '#d0e8a0', 'Puedes esprintar como acción adicional cada turno.', { concentration: true });
S('detectar-magia', 'Detectar magia', 1, 'Acción', 0, 'yo', 'aura', '#a0c8ff', 'Notas la magia a 30 pies.', { concentration: true });
// ---------- Más de nivel 2 ----------
S('paso-brumoso', 'Paso brumoso', 2, 'Adicional', 0, 'yo', 'aura', '#cfd8ff', 'Te teletransportas hasta 30 pies (el DM recoloca la ficha con Mayús).');
S('rayo-abrasador', 'Rayo abrasador', 2, 'Acción', 120, 'uno', 'proyectil', '#ff6a1f', 'Tres rayos de 2d6 (aquí van juntos en una tirada).', hit('6d6', 'fuego', 2));
S('arma-espiritual', 'Arma espiritual', 2, 'Adicional', 60, 'uno', 'proyectil', '#ffe9a8', 'Arma flotante que ataca como acción adicional cada turno.', hit('1d8', 'fuerza'));
S('inmovilizar-persona', 'Inmovilizar persona', 2, 'Acción', 60, 'varios', 'aura', '#e0c0ff', 'Humanoides paralizados; repiten la salvación cada turno.', save('wis', 'nada', { max: 1, maxUp: 1, condition: 'Paralizado', rounds: 10, concentration: true }));
S('rayo-lunar', 'Rayo lunar', 2, 'Acción', 120, 'varios', 'onda', '#d8e4ff', 'Columna de luz de 5 pies de radio.', save('con', 'mitad', { damage: '2d10', damageType: 'radiante', up: 1, radius: 5, concentration: true }));
S('silencio', 'Silencio', 2, 'Acción', 120, 'yo', 'onda', '#9a9ab0', 'Esfera de 20 pies sin sonido ni conjuros verbales.', { concentration: true, radius: 20 });
S('oscuridad', 'Oscuridad', 2, 'Acción', 60, 'yo', 'onda', '#5a4a7a', 'Esfera de 15 pies de oscuridad mágica.', { concentration: true, radius: 15 });
S('restablecimiento-menor', 'Restablecimiento menor', 2, 'Acción', 5, 'uno', 'aura', '#c8f0c0', 'Quita una enfermedad, ceguera, sordera, parálisis o veneno.');
S('ceguera-sordera', 'Ceguera/Sordera', 2, 'Acción', 30, 'varios', 'aura', '#7a7a8a', 'Ciegas o ensordeces; repite la salvación cada turno.', save('con', 'nada', { max: 1, maxUp: 1, condition: 'Cegado', rounds: 10 }));
// ---------- Nivel 3 y superiores ----------
S('bola-de-fuego', 'Bola de fuego', 3, 'Acción', 150, 'varios', 'onda', '#ff6a1f', 'Explosión de 20 pies de radio.', save('dex', 'mitad', { damage: '8d6', damageType: 'fuego', up: 1, radius: 20 }));
S('relampago', 'Relámpago', 3, 'Acción', 100, 'varios', 'proyectil', '#7fc4ff', 'Línea de 100 pies.', save('dex', 'mitad', { damage: '8d6', damageType: 'relámpago', up: 1 }));
S('contrahechizo', 'Contrahechizo', 3, 'Reacción', 60, 'uno', 'aura', '#9ab0ff', 'Interrumpes un conjuro de nivel 3 o menos.');
S('disipar-magia', 'Disipar magia', 3, 'Acción', 120, 'uno', 'aura', '#b0d0ff', 'Terminas un conjuro de nivel 3 o menos.');
S('acelerar', 'Acelerar', 3, 'Acción', 30, 'uno', 'aura', '#ffe36a', 'Doble velocidad, +2 CA y una acción más.', { condition: 'Acelerado', rounds: 10, concentration: true });
S('ralentizar', 'Ralentizar', 3, 'Acción', 120, 'varios', 'onda', '#8a9ab0', 'Hasta seis criaturas: media velocidad, -2 CA y sin reacciones.', save('wis', 'nada', { max: 6, condition: 'Ralentizado', rounds: 10, concentration: true }));
S('volar', 'Volar', 3, 'Acción', 5, 'varios', 'aura', '#bfe4ff', 'Velocidad de vuelo de 60 pies.', { max: 1, maxUp: 1, concentration: true });
S('espiritus-guardianes', 'Espíritus guardianes', 3, 'Acción', 15, 'varios', 'onda', '#ffe9a8', 'Espíritus a 15 pies de ti que dañan y frenan.', save('wis', 'mitad', { damage: '3d8', damageType: 'radiante', up: 1, concentration: true }));
S('palabra-de-curacion-en-masa', 'Palabra de curación en masa', 3, 'Adicional', 60, 'varios', 'aura', '#8ff08f', 'Hasta seis criaturas.', { max: 6, heal: true, damage: '1d4', up: 1 });
S('revivir', 'Revivir', 3, 'Acción', 5, 'uno', 'aura', '#fff0b0', 'Alguien muerto hace menos de 1 minuto vuelve con 1 PG.');
S('patron-hipnotico', 'Patrón hipnótico', 3, 'Acción', 120, 'varios', 'onda', '#ff9aff', 'Cubo de 30 pies: quien falla queda incapacitado.', save('wis', 'nada', { condition: 'Incapacitado', rounds: 10, radius: 15, concentration: true }));
S('toque-vampirico', 'Toque vampírico', 3, 'Acción', 5, 'uno', 'proyectil', '#a03a4a', 'Recuperas la mitad del daño.', hit('3d6', 'necrótico', 1, { concentration: true }));
S('tormenta-de-hielo', 'Tormenta de hielo', 4, 'Acción', 300, 'varios', 'onda', '#bfe8ff', 'Granizo en 20 pies de radio.', save('dex', 'mitad', { damage: '6d8', damageType: 'frío y contundente', up: 1, radius: 20 }));
S('destierro', 'Destierro', 4, 'Acción', 60, 'varios', 'aura', '#9a7aff', 'Quien falla desaparece hasta 1 minuto.', save('cha', 'nada', { max: 1, maxUp: 1, fail: 'desterrado', concentration: true }));
S('cono-de-frio', 'Cono de frío', 5, 'Acción', 60, 'varios', 'onda', '#9fe4ff', 'Cono de 60 pies.', save('con', 'mitad', { damage: '8d8', damageType: 'frío', up: 1 }));
S('curar-heridas-en-masa', 'Curar heridas en masa', 5, 'Acción', 60, 'varios', 'aura', '#8ff08f', 'Hasta seis criaturas.', { max: 6, heal: true, damage: '3d8', up: 1 });
S('descarga-de-llamas', 'Descarga de llamas', 5, 'Acción', 60, 'varios', 'onda', '#ffb04a', 'Columna de fuego divino de 10 pies de radio.', save('dex', 'mitad', { damage: '8d6', damageType: 'fuego y radiante', up: 1, radius: 10 }));
S('desintegrar', 'Desintegrar', 6, 'Acción', 60, 'uno', 'proyectil', '#7aff5a', 'Rayo que reduce a polvo.', save('dex', 'nada', { damage: '10d6+40', damageType: 'fuerza', up: 3 }));

// ---------- Conjuros con zona, repetición o invocación ----------
S('nube-de-oscurecimiento', 'Nube de oscurecimiento', 1, 'Acción', 120, 'yo', 'onda', '#a9b4c0', 'Niebla en 20 pies de radio: dentro nadie ve bien.', { concentration: true, radius: 20 });
S('escudo-de-la-fe', 'Escudo de la fe', 1, 'Adicional', 60, 'uno', 'aura', '#ffe9a8', '+2 a la CA del objetivo.', { condition: 'Protegido', concentration: true });
S('orden-imperiosa', 'Orden imperiosa', 1, 'Acción', 60, 'varios', 'aura', '#e0c060', 'Una palabra: quien falla se tira al suelo y pierde su turno.', save('wis', 'nada', { max: 1, maxUp: 1, condition: 'Derribado', fail: 'obedece la orden' }));
S('flecha-acida', 'Flecha ácida', 2, 'Acción', 90, 'uno', 'proyectil', '#b8e03a', 'Dardo de ácido.', hit('4d4', 'ácido', 1));
S('esfera-flamigera', 'Esfera flamígera', 2, 'Acción', 60, 'varios', 'onda', '#ff7a2a', 'Bola de fuego rodante: quema a quien termina su turno a 5 pies. La mueves 30 pies como acción adicional.', save('dex', 'mitad', { damage: '2d6', damageType: 'fuego', up: 1, concentration: true, rounds: 10 }));
S('nube-de-dagas', 'Nube de dagas', 2, 'Acción', 60, 'varios', 'onda', '#cfd6e0', 'Dagas que giran en una casilla y cortan a quien entra o empieza su turno ahí.', { damage: '4d4', damageType: 'cortante', up: 2, concentration: true, rounds: 10 });
S('crecimiento-espinoso', 'Crecimiento espinoso', 2, 'Acción', 150, 'varios', 'onda', '#6a9a3a', 'Espinas en 20 pies de radio: terreno difícil y 2d4 por cada 5 pies que se camina dentro.', { damage: '2d4', damageType: 'perforante', radius: 20, concentration: true });
S('nube-apestosa', 'Nube apestosa', 3, 'Acción', 90, 'varios', 'onda', '#a8b84a', 'Gas en 20 pies de radio: quien empieza su turno dentro y falla pierde la acción.', save('con', 'nada', { fail: 'pierde su acción entre arcadas', radius: 20, concentration: true, rounds: 10 }));
S('hambre-de-hadar', 'Hambre de Hadar', 3, 'Acción', 150, 'varios', 'onda', '#4a3a7a', 'Vacío helado en 20 pies de radio: 2d6 al empezar el turno dentro. Terreno difícil y oscuridad.', { damage: '2d6', damageType: 'frío', radius: 20, concentration: true, rounds: 10 });
S('llamar-al-relampago', 'Llamar al relámpago', 3, 'Acción', 120, 'varios', 'onda', '#7fc4ff', 'Un rayo cae en 5 pies de radio, y otro cada turno como acción.', save('dex', 'mitad', { damage: '3d10', damageType: 'relámpago', up: 1, radius: 5, concentration: true, rounds: 100 }));
S('muro-de-fuego', 'Muro de fuego', 4, 'Acción', 120, 'varios', 'onda', '#ff5a1f', 'Muro de 60 pies de largo que corta el paso: quema al aparecer, al cruzarlo y al terminar el turno dentro.', save('dex', 'mitad', { damage: '5d8', damageType: 'fuego', up: 1, concentration: true, rounds: 10 }));
S('invisibilidad-mejorada', 'Invisibilidad mejorada', 4, 'Acción', 5, 'uno', 'aura', '#d8e8f0', 'Invisible aunque ataque o lance conjuros.', { condition: 'Invisible', concentration: true, rounds: 10 });
S('marchitar', 'Marchitar', 4, 'Acción', 30, 'uno', 'proyectil', '#7a6a4a', 'Seca la humedad del cuerpo.', save('con', 'mitad', { damage: '8d8', damageType: 'necrótico', up: 1 }));
S('nube-aniquiladora', 'Nube aniquiladora', 5, 'Acción', 120, 'varios', 'onda', '#9acb4a', 'Niebla venenosa en 20 pies de radio.', save('con', 'mitad', { damage: '5d8', damageType: 'veneno', up: 1, radius: 20, concentration: true, rounds: 100 }));
S('plaga-de-insectos', 'Plaga de insectos', 5, 'Acción', 300, 'varios', 'onda', '#8a7a3a', 'Enjambre en 20 pies de radio: terreno difícil y mordeduras.', save('con', 'mitad', { damage: '4d10', damageType: 'perforante', up: 1, radius: 20, concentration: true, rounds: 100 }));
S('dedo-de-la-muerte', 'Dedo de la muerte', 7, 'Acción', 60, 'uno', 'proyectil', '#6a3a7a', 'Energía negativa.', save('con', 'mitad', { damage: '7d8+30', damageType: 'necrótico' }));
S('encontrar-familiar', 'Encontrar familiar', 1, '1 minuto', 10, 'yo', 'aura', '#c0d8ff', 'Un espíritu con forma de animal te sirve. No ataca, pero explora y ayuda.');
S('encontrar-corcel', 'Encontrar corcel', 2, '1 minuto', 30, 'yo', 'aura', '#fff0b0', 'Una montura espiritual leal.');
S('invocar-animales', 'Invocar animales', 3, 'Acción', 60, 'yo', 'aura', '#a8d870', 'Espíritus feéricos con forma de bestia pelean por ti.', { concentration: true });
S('animar-a-los-muertos', 'Animar a los muertos', 3, '1 minuto', 10, 'yo', 'aura', '#8fbf8a', 'Huesos o cadáveres que obedecen tus órdenes.');
S('invocar-muerto-viviente', 'Invocar muerto viviente', 3, 'Acción', 90, 'yo', 'aura', '#8fd0b8', 'Un espíritu no muerto pelea por ti (con las estadísticas del SRD).', { concentration: true });
S('invocar-seres-del-bosque', 'Invocar seres del bosque', 4, 'Acción', 60, 'yo', 'aura', '#b8e08a', 'Criaturas feéricas acuden a tu llamada.', { concentration: true });
S('invocar-elemental', 'Invocar elemental', 5, '1 minuto', 90, 'yo', 'aura', '#ffb36b', 'Un elemental a tus órdenes mientras te concentres.', { concentration: true });

moreSpells(S);

const pets = (...list: [string, number, string][]): SummonOption[] => list.map(([m, n, label]) => ({ monster: `srd-${m}`, n, label }));
/** Reglas añadidas a los conjuros de arriba. */
const RULES: Record<string, Partial<Spell>> = {
  'contacto-electrizante': { noReact: true },
  'rayo-de-escarcha': { condition: 'Frenado', rounds: 1 },
  estabilizar: { special: 'estabilizar' },
  dormir: { pool: '5d8', condition: 'Inconsciente', rounds: 10 },
  'armadura-de-mago': { condition: 'Armadura de mago' },
  heroismo: { condition: 'Heroico', rounds: 10 },
  maleficio: { mark: '1d6', use: { cost: 'adicional', kind: 'marcar', range: 90, label: 'Pasar la maldición' } },
  'marca-del-cazador': { mark: '1d6', use: { cost: 'adicional', kind: 'marcar', range: 90, label: 'Pasar la marca' } },
  'retirada-expeditiva': { rounds: 100, use: { cost: 'adicional', kind: 'esprintar', range: 0, label: 'Esprintar' } },
  grasa: { rounds: 10, zone: { on: ['lanzar', 'entrar', 'fin'], hard: true } },
  enredar: { rounds: 10, zone: { on: ['lanzar'], hard: true } },
  telarana: { text: 'Cubo de 20 pies de telarañas: terreno difícil. Quien entra o empieza su turno ahí y falla queda apresado.', zone: { on: ['entrar', 'inicio'], hard: true } },
  silencio: { target: 'many', rounds: 100, text: 'Esfera de 20 pies sin sonido: dentro no se pueden lanzar conjuros.', zone: { on: [], silent: true } },
  oscuridad: { target: 'many', rounds: 100, zone: { on: [], dark: true } },
  'nube-de-oscurecimiento': { target: 'many', zone: { on: [], dark: true } },
  'rayo-lunar': { rounds: 10, text: 'Columna de luz de 5 pies de radio: daña a quien entra o empieza su turno en ella. La mueves 60 pies como acción.', zone: { on: ['entrar', 'inicio'] }, use: { cost: 'accion', kind: 'mover', range: 60, label: 'Mover el rayo' } },
  'espiritus-guardianes': {
    range: 0, rounds: 100, text: 'Espíritus en un radio de 15 pies que se mueve contigo. Los enemigos avanzan a media velocidad y reciben el daño al entrar o al empezar su turno dentro.',
    zone: { on: ['entrar', 'inicio'], follow: true, foes: true, hard: true },
  },
  'esfera-flamigera': { zone: { on: ['fin'] }, use: { cost: 'adicional', kind: 'mover', range: 30, label: 'Mover la esfera' } },
  'nube-de-dagas': { zone: { on: ['entrar', 'inicio'] } },
  'crecimiento-espinoso': { rounds: 100, zone: { on: ['paso'], hard: true } },
  'nube-apestosa': { zone: { on: ['inicio'], stun: true } },
  'hambre-de-hadar': { zone: { on: ['inicio'], hard: true, dark: true } },
  'nube-aniquiladora': { zone: { on: ['entrar', 'inicio'] } },
  'plaga-de-insectos': { zone: { on: ['lanzar', 'entrar', 'fin'], hard: true } },
  'muro-de-fuego': { zone: { on: ['lanzar', 'entrar', 'fin'] } },
  'llamar-al-relampago': { use: { cost: 'accion', kind: 'repetir', range: 120, label: 'Otro rayo' } },
  'arma-espiritual': { rounds: 10, use: { cost: 'adicional', kind: 'repetir', range: 60, label: 'Atacar con el arma' } },
  'calentar-metal': { rounds: 10, use: { cost: 'adicional', kind: 'repetir', range: 60, same: true, label: 'Volver a quemar' } },
  'toque-vampirico': { rounds: 10, drain: true, use: { cost: 'accion', kind: 'repetir', range: 5, label: 'Otro toque' } },
  'inmovilizar-persona': { again: true },
  'ceguera-sordera': { again: true },
  ralentizar: { again: true },
  'patron-hipnotico': {},
  'paso-brumoso': { range: 30, target: 'many', teleport: true, text: 'Te teletransportas hasta 30 pies a un lugar que veas, sin provocar ataques.' },
  'restablecimiento-menor': { cures: ['Cegado', 'Ensordecido', 'Paralizado', 'Envenenado'] },
  contrahechizo: { special: 'contrahechizo', text: 'Cuando alguien a 60 pies lanza un conjuro, lo interrumpes: seguro hasta el nivel del espacio que gastes; más alto, con una prueba.' },
  'disipar-magia': { special: 'disipar', text: 'Termina los conjuros activos sobre el objetivo: seguro hasta el nivel del espacio; más altos, con una prueba.' },
  revivir: { special: 'revivir' },
  destierro: { condition: 'Desterrado', rounds: 10 },
  volar: { condition: 'Volando' },
  'arma-magica': { condition: 'Arma mágica', rounds: 600, text: 'Un arma no mágica gana +1 a ataque y daño (+2 con nivel 4, +3 con nivel 6).' },
  'encontrar-familiar': { target: 'many', calm: true, summon: pets(['buho', 1, 'Búho'], ['gato', 1, 'Gato'], ['cuervo', 1, 'Cuervo'], ['halcon', 1, 'Halcón'], ['murcielago', 1, 'Murciélago'], ['arana', 1, 'Araña'], ['rata', 1, 'Rata']) },
  'encontrar-corcel': { target: 'many', summon: pets(['caballo-de-guerra', 1, 'Caballo de guerra'], ['lobo-terrible', 1, 'Lobo terrible']) },
  'invocar-animales': { target: 'many', rounds: 600, summon: pets(['oso-polar', 1, '1 oso polar'], ['oso-pardo', 2, '2 osos pardos'], ['lobo-terrible', 2, '2 lobos terribles'], ['lobo', 8, '8 lobos']) },
  'animar-a-los-muertos': { target: 'many', summon: pets(['esqueleto', 1, 'Esqueleto'], ['zombi', 1, 'Zombi']) },
  'invocar-muerto-viviente': { target: 'many', rounds: 600, summon: pets(['necrofago', 1, 'Necrófago'], ['sombra', 1, 'Sombra'], ['espectro', 1, 'Espectro']) },
  'invocar-seres-del-bosque': { target: 'many', rounds: 600, summon: pets(['driade', 1, 'Dríade'], ['satiro', 4, '4 sátiros'], ['perro-intermitente', 8, '8 perros intermitentes']) },
  'invocar-elemental': { target: 'many', rounds: 600, summon: pets(['elemental-de-fuego', 1, 'De fuego'], ['elemental-de-agua', 1, 'De agua'], ['elemental-de-aire', 1, 'De aire'], ['elemental-de-tierra', 1, 'De tierra']) },
};
for (const s of SPELLS) Object.assign(s, RULES[s.id]);

export const SPELL_BY_ID = new Map(SPELLS.map((s) => [s.id, s]));

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|\*/g, '').trim();
const BY_NAME = new Map(SPELLS.map((s) => [plain(s.name), s]));
// El mismo conjuro según la traducción
for (const [other, id] of Object.entries({
  bendicion: 'bendecir', enmaranar: 'enredar', enmarañar: 'enredar', maraña: 'enredar', 'golpe flamigero': 'descarga-de-llamas', 'escudo de fe': 'escudo-de-la-fe', 'sordera/ceguera': 'ceguera-sordera',
  'agarre electrizante': 'contacto-electrizante', 'crear llama': 'producir-llama', 'conjurar elemental': 'invocar-elemental', 'conjurar animales': 'invocar-animales', 'burla danina': 'burla-cruel',
  'guardianes espirituales': 'espiritus-guardianes', 'espiritus guardianes': 'espiritus-guardianes', 'encontrar un familiar': 'encontrar-familiar', 'golpe certero': 'impacto-certero', 'bola de fuego de explosion retardada': 'bola-de-fuego-retardada',
  'tanido de los muertos': 'tanido-funebre', 'doblar por los muertos': 'tanido-funebre', 'risa horrible de tasha': 'risa-horrible', 'piel de corteza': 'piel-robliza', 'curar completamente': 'curar', sanar: 'curar', herir: 'danar', 'escudrinamiento': 'escudrinar',
  'enjambre de meteoros': 'lluvia-de-meteoros', 'palabra de poder matar': 'palabra-de-poder-matar', 'palabra de poder aturdir': 'palabra-de-poder-aturdir', 'proteccion contra el mal y el bien': 'resguardo-del-bien-y-el-mal',
  'infligir maldicion': 'lanzar-maldicion', 'tentaculos negros de evard': 'tentaculos-negros', 'custodia contra la muerte': 'guarda-contra-la-muerte', 'resguardo contra la muerte': 'guarda-contra-la-muerte', 'zancada larga': 'zancada-prodigiosa',
  'vision oscura': 'vision-en-la-oscuridad', 'rayo de sol': 'rayo-solar', 'estallido solar': 'explosion-solar', 'muro de cuchillas': 'barrera-de-cuchillas', 'zarcillos de hadar': 'brazos-de-hadar',
  'conjurar criaturas del bosque': 'invocar-seres-del-bosque', 'nube de niebla': 'nube-de-oscurecimiento', 'crecimiento de espinas': 'crecimiento-espinoso', 'marca del cazador': 'marca-del-cazador',
  'convocar muerto viviente': 'invocar-muerto-viviente', 'animar muertos': 'animar-a-los-muertos', 'palabra curativa': 'palabra-de-curacion', 'palabra sanadora': 'palabra-de-curacion',
}))
  BY_NAME.set(plain(other), SPELL_BY_ID.get(id)!);
export const spellByName = (name: string): Spell | undefined => BY_NAME.get(plain(name));

/** Reglas de un conjuro de la ficha: las de la biblioteca (por id o por nombre) o las importadas con él. */
export const spellOf = (s: CharSpell): Spell | undefined => SPELL_BY_ID.get(s.id) ?? (s.data && !s.id.startsWith('hb') ? spellByName(s.data.name) : undefined) ?? s.data;

const DICE = /^\d{1,2}d\d{1,3}([+-]\d{1,3})?$/;
/** Deja un conjuro importado en la forma que espera el motor (null si no sirve). */
export function cleanSpell(d: unknown): Spell | null {
  const s = d as Partial<Spell> | undefined;
  if (!s || typeof s !== 'object' || !s.id || !s.name) return null;
  const num = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  const pick = <T extends string>(v: unknown, all: readonly T[]) => all.find((x) => x === v);
  return {
    id: String(s.id).slice(0, 80), name: String(s.name).slice(0, 80), level: num(s.level, 9),
    time: pick(s.time, ['Acción', 'Adicional', 'Reacción', '1 minuto'] as const) ?? 'Acción',
    range: num(s.range, 5000), text: String(s.text ?? '').slice(0, 600),
    target: pick(s.target, ['self', 'one', 'many'] as const) ?? 'one',
    attack: !!s.attack || undefined, save: pick(s.save, ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const),
    onSave: pick(s.onSave, ['mitad', 'nada', 'igual'] as const),
    damage: DICE.test(s.damage ?? '') ? s.damage : undefined, damageType: s.damageType ? String(s.damageType).slice(0, 30) : undefined,
    up: num(s.up, 9) || undefined, heal: !!s.heal || undefined, concentration: !!s.concentration || undefined, radius: num(s.radius, 300) || undefined,
    fx: pick(s.fx, ['proyectil', 'onda', 'aura'] as const) ?? 'aura', color: /^#[0-9a-f]{6}$/i.test(s.color ?? '') ? s.color! : '#c9b48a',
  };
}

type Caster = Pick<Character, 'abilities' | 'level' | 'spellAbility' | 'fixed'>;
export const spellMod = (c: Caster) => abilityMod(c.abilities[c.spellAbility ?? 'int']);
export const spellAttack = (c: Caster) => c.fixed?.atk ?? spellMod(c) + proficiencyBonus(c.level);
export const spellDc = (c: Caster) => c.fixed?.dc ?? 8 + spellAttack(c);

export const maxTargets = (s: Spell, slot: number) =>
  s.target === 'many' ? (s.max ? s.max + (s.maxUp ?? 0) * Math.max(0, slot - s.level) : 20) : 1;

/** Dados del conjuro con un espacio dado (los trucos crecen con el nivel del personaje). */
export function spellDice(s: Spell, slot: number, c: Caster): string {
  if (!s.damage) return '';
  if (s.darts) return `${s.darts + Math.max(0, slot - s.level)}d4+${s.darts + Math.max(0, slot - s.level)}`;
  const m = /^(\d+)(d\d+)(.*)$/.exec(s.damage);
  if (!m) return String(Number(s.damage) + (s.up ?? 0) * Math.max(0, slot - s.level));
  const n = s.level === 0 ? [17, 11, 5].filter((l) => c.level >= l).length + Number(m[1]) : Number(m[1]) + (s.up ?? 0) * Math.max(0, slot - s.level);
  const mod = s.heal && !s.plain ? spellMod(c) : 0;
  return `${n}${m[2]}${m[3]}${mod > 0 ? `+${mod}` : mod < 0 ? mod : ''}`;
}

/** Reacciones que la mesa pregunta sola cuando se da el caso: no se lanzan a mano en combate. */
export const PROMPTED = ['escudo', 'absorber-elementos', 'reprension-infernal', 'contrahechizo'];
