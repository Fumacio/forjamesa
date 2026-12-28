// Segunda parte de la biblioteca de conjuros. Mismo formato que shared/spells.ts, con resúmenes propios.
import type { Ability } from './types.ts';
import type { Spell, ZoneRule } from './spells.ts';

type Add = (id: string, name: string, level: number, time: Spell['time'], range: number, who: 'uno' | 'varios' | 'yo', fx: Spell['fx'], color: string, text: string, extra?: Partial<Spell>) => void;

export function moreSpells(S: Add) {
  const save = (ability: Ability, onSave: 'mitad' | 'nada', more: Partial<Spell> = {}): Partial<Spell> => ({ save: ability, onSave, ...more });
  const conc = (rounds: number, more: Partial<Spell> = {}): Partial<Spell> => ({ concentration: true, rounds, ...more });
  const zone = (on: ZoneRule['on'], more: Partial<ZoneRule> = {}): Partial<Spell> => ({ zone: { on, ...more } });
  /** Castigos: se lanzan sobre uno mismo y se descargan en el próximo golpe. */
  const smite = (damage: string | undefined, damageType: string, s: NonNullable<Spell['smite']>, up = 0): Partial<Spell> => conc(10, { condition: 'Golpe cargado', damage, damageType, up, smite: s });

  // ---------- Trucos ----------
  S('impacto-certero', 'Impacto certero', 0, 'Acción', 30, 'yo', 'aura', '#c0d8ff', 'Lees la guardia de tu rival: ventaja en tu próximo ataque.', conc(2, { condition: 'Ayudado' }));
  S('proteccion-contra-armas', 'Protección contra armas', 0, 'Acción', 0, 'yo', 'aura', '#b9c6d8', 'Resistencia a golpes, cortes y perforaciones hasta tu próximo turno.', { condition: 'Piel pétrea', rounds: 1 });
  S('tanido-funebre', 'Tañido fúnebre', 0, 'Acción', 60, 'uno', 'onda', '#8a7ab0', 'Una campana doblando a muerto: 1d8, o 1d12 si ya está herido.', save('wis', 'nada', { damage: '1d8', damageType: 'necrótico', hurtDie: 'd12' }));
  S('palabra-radiante', 'Palabra radiante', 0, 'Acción', 5, 'varios', 'onda', '#ffe28a', 'Una palabra divina quema a quienes elijas en 5 pies a tu alrededor.', save('con', 'nada', { damage: '1d6', damageType: 'radiante', radius: 5 }));
  S('estallido-de-trueno', 'Estallido de trueno', 0, 'Acción', 5, 'varios', 'onda', '#8fb8ff', 'Un chasquido atronador en 5 pies a tu alrededor.', save('con', 'nada', { damage: '1d6', damageType: 'trueno', radius: 5 }));
  S('escarchar', 'Escarchar', 0, 'Acción', 60, 'uno', 'proyectil', '#9fe4ff', 'Escarcha que entumece las manos.', save('con', 'nada', { damage: '1d6', damageType: 'frío' }));
  S('crear-hoguera', 'Crear hoguera', 0, 'Acción', 60, 'varios', 'onda', '#ff8a3a', 'Fuego en un cubo de 5 pies: quema al aparecer, al entrar y al terminar el turno ahí.', save('dex', 'nada', conc(10, { damage: '1d8', damageType: 'fuego', ...zone(['lanzar', 'entrar', 'fin']) })));
  S('shillelagh', 'Shillelagh', 0, 'Adicional', 0, 'yo', 'aura', '#9ac46a', 'Tu garrote o bastón pega con tu característica mágica y hace 1d8 durante 1 minuto.');
  S('luces-danzantes', 'Luces danzantes', 0, 'Acción', 120, 'yo', 'aura', '#ffe9a8', 'Cuatro luces que mueves a tu gusto mientras te concentres.', { concentration: true });
  S('mensaje', 'Mensaje', 0, 'Acción', 120, 'uno', 'aura', '#c0d8ff', 'Susurras a alguien y solo esa persona te oye y puede contestar.');
  S('amistad', 'Amistad', 0, 'Acción', 0, 'yo', 'aura', '#ff9fc4', 'Ventaja en Carisma con una criatura no hostil; al acabar sabe que la engañaste.', { concentration: true });
  S('druidismo', 'Druidismo', 0, 'Acción', 30, 'yo', 'aura', '#9ac46a', 'Un pequeño prodigio natural: brota una flor, predices el tiempo, enciendes una vela.');

  // ---------- Nivel 1 ----------
  S('falsa-vida', 'Falsa vida', 1, 'Acción', 0, 'yo', 'aura', '#8fbf8a', 'Ganas 1d4 + 4 PG temporales (5 más por nivel).', { temp: '1d4+4', tempUp: 5 });
  S('armadura-de-agathys', 'Armadura de Agathys', 1, 'Acción', 0, 'yo', 'aura', '#9fe4ff', '5 PG temporales por nivel. Mientras duren, quien te golpee cuerpo a cuerpo recibe ese mismo daño de frío.', { temp: '5', tempUp: 5, thorns: '5', thornsUp: 5, damageType: 'frío', condition: 'Escarcha', rounds: 600 });
  S('brazos-de-hadar', 'Brazos de Hadar', 1, 'Acción', 5, 'varios', 'onda', '#6a4a8a', 'Tentáculos oscuros en 10 pies a tu alrededor; quien falla no puede reaccionar.', save('str', 'mitad', { damage: '2d6', damageType: 'necrótico', up: 1, radius: 10, noReact: true }));
  S('rayo-nauseabundo', 'Rayo nauseabundo', 1, 'Acción', 60, 'uno', 'proyectil', '#a8c43a', 'Rayo verdoso: además del daño, CON o queda envenenado.', { attack: true, damage: '2d8', damageType: 'veneno', up: 1, hitSave: 'con', condition: 'Envenenado', rounds: 1 });
  S('risa-horrible', 'Risa horrible', 1, 'Acción', 30, 'uno', 'aura', '#ffb8e0', 'Cae al suelo riendo sin control. Repite la salvación al final de cada turno.', save('wis', 'nada', conc(10, { condition: 'Incapacitado', again: true, fail: 'se cae de la risa' })));
  S('rayo-de-bruja', 'Rayo de bruja', 1, 'Acción', 30, 'uno', 'proyectil', '#7fc4ff', 'Un arco de relámpago que te une al objetivo: cada turno puedes repetir 1d12 con tu acción, sin tirar.', conc(10, { attack: true, damage: '1d12', damageType: 'relámpago', up: 1, condition: 'Electrizado', use: { cost: 'accion', kind: 'repetir', range: 30, same: true, sure: true, label: 'Mantener la descarga' } }));
  S('susurros-disonantes', 'Susurros disonantes', 1, 'Acción', 60, 'uno', 'aura', '#c77dd1', 'Una melodía atroz: si falla, gasta su reacción en huir.', save('wis', 'mitad', { damage: '3d6', damageType: 'psíquico', up: 1, noReact: true, fail: 'huye con su reacción' }));
  S('resguardo-del-bien-y-el-mal', 'Protección contra el bien y el mal', 1, 'Acción', 5, 'uno', 'aura', '#fff0b0', 'Aberraciones, celestiales, elementales, feéricos, infernales y muertos vivientes lo atacan con desventaja y no lo asustan ni hechizan.', conc(100, { condition: 'Resguardado' }));
  S('zancada-prodigiosa', 'Zancada prodigiosa', 1, 'Acción', 5, 'varios', 'aura', '#a8d870', '+10 pies de velocidad durante 1 hora.', { max: 1, maxUp: 1, condition: 'Veloz', rounds: 600 });
  S('favor-divino', 'Favor divino', 1, 'Adicional', 0, 'yo', 'aura', '#ffe28a', 'Tus golpes con arma suman 1d4 radiante.', conc(10, { condition: 'Favor divino' }));
  S('castigo-abrasador', 'Castigo abrasador', 1, 'Adicional', 0, 'yo', 'aura', '#ff7a2a', 'Tu próximo golpe cuerpo a cuerpo suma 1d6 de fuego y prende al objetivo.', smite('1d6', 'fuego', {}, 1));
  S('castigo-atronador', 'Castigo atronador', 1, 'Adicional', 0, 'yo', 'aura', '#8fb8ff', 'Tu próximo golpe suma 2d6 de trueno; FUE o cae derribado.', smite('2d6', 'trueno', { save: 'str', condition: 'Derribado' }));
  S('castigo-colerico', 'Castigo colérico', 1, 'Adicional', 0, 'yo', 'aura', '#c77dd1', 'Tu próximo golpe suma 1d6 psíquico; SAB o queda asustado.', smite('1d6', 'psíquico', { save: 'wis', condition: 'Asustado' }));
  S('golpe-apresador', 'Golpe apresador', 1, 'Adicional', 0, 'yo', 'aura', '#6a9a3a', 'Tu próximo impacto con arma hace brotar zarzas: FUE o queda apresado.', smite(undefined, 'perforante', { save: 'str', condition: 'Apresado', any: true }));
  S('caida-de-pluma', 'Caída de pluma', 1, 'Reacción', 60, 'varios', 'aura', '#e8f0f8', 'Hasta cinco criaturas caen despacio y sin daño.', { max: 5 });
  S('salto', 'Salto', 1, 'Acción', 5, 'uno', 'aura', '#a8d870', 'Triplica la distancia de salto durante 1 minuto.');
  S('identificar', 'Identificar', 1, '1 minuto', 5, 'yo', 'aura', '#c0d8ff', 'Sabes qué hace un objeto mágico. Ritual.');
  S('alarma', 'Alarma', 1, '1 minuto', 30, 'yo', 'aura', '#ffe08a', 'Te avisa si alguien entra en la zona protegida durante 8 horas. Ritual.');
  S('comprender-idiomas', 'Comprender idiomas', 1, 'Acción', 0, 'yo', 'aura', '#c0d8ff', 'Entiendes cualquier idioma que oigas o leas durante 1 hora. Ritual.');
  S('hablar-con-animales', 'Hablar con animales', 1, 'Acción', 0, 'yo', 'aura', '#a8d870', 'Conversas con bestias durante 10 minutos. Ritual.');
  S('buenas-bayas', 'Buenas bayas', 1, 'Acción', 0, 'yo', 'aura', '#8ff08f', 'Diez bayas: cada una cura 1 PG y alimenta un día.');
  S('crear-o-destruir-agua', 'Crear o destruir agua', 1, 'Acción', 30, 'yo', 'aura', '#6fb8e8', 'Creas o destruyes hasta 40 litros de agua.');
  S('purificar-comida', 'Purificar comida y bebida', 1, 'Acción', 10, 'yo', 'aura', '#e8f0d8', 'Quita veneno y enfermedad de la comida y la bebida. Ritual.');
  S('imagen-silenciosa', 'Imagen silenciosa', 1, 'Acción', 60, 'yo', 'aura', '#c79bff', 'Ilusión visual de hasta un cubo de 15 pies.', { concentration: true });
  S('disco-flotante', 'Disco flotante', 1, 'Acción', 30, 'yo', 'aura', '#b79bff', 'Un disco de fuerza carga hasta 225 kg y te sigue. Ritual.');
  S('sirviente-invisible', 'Sirviente invisible', 1, 'Acción', 60, 'yo', 'aura', '#d8e8f0', 'Una fuerza invisible hace tareas simples durante 1 hora. Ritual.');

  // ---------- Nivel 2 ----------
  S('sugestion', 'Sugestión', 2, 'Acción', 30, 'uno', 'aura', '#ff9fc4', 'Sigue una sugerencia razonable durante hasta 8 horas.', save('wis', 'nada', conc(4800, { condition: 'Hechizado', fail: 'acepta la sugerencia' })));
  S('piel-robliza', 'Piel robliza', 2, 'Acción', 5, 'uno', 'aura', '#8a7a4a', 'Su CA no puede bajar de 16.', conc(600, { condition: 'Piel robliza' }));
  S('rafaga-de-viento', 'Ráfaga de viento', 2, 'Acción', 60, 'varios', 'onda', '#d8e8f0', 'Viento en línea de 60 pies: quien falla retrocede 15 pies.', save('str', 'nada', { concentration: true, fail: 'retrocede 15 pies' }));
  S('plegaria-de-curacion', 'Plegaria de curación', 2, '1 minuto', 30, 'varios', 'aura', '#8ff08f', 'Hasta seis criaturas. Tarda 10 minutos.', { max: 6, heal: true, damage: '2d8', up: 1 });
  S('rayo-debilitador', 'Rayo debilitador', 2, 'Acción', 60, 'uno', 'proyectil', '#5a5a7a', 'Sus golpes con arma hacen la mitad. Repite CON al final de cada turno.', conc(10, { attack: true, save: 'con', condition: 'Debilitado', again: true }));
  S('vision-en-la-oscuridad', 'Visión en la oscuridad', 2, 'Acción', 5, 'uno', 'aura', '#7a8ad0', 'Ve en la oscuridad hasta 60 pies durante 8 horas.', { condition: 'Visión nocturna', rounds: 4800 });
  S('castigo-marcador', 'Castigo marcador', 2, 'Adicional', 0, 'yo', 'aura', '#ffe28a', 'Tu próximo golpe suma 2d6 radiante y el objetivo brilla: no puede ser invisible.', smite('2d6', 'radiante', { condition: 'Iluminado' }, 1));
  S('corona-de-locura', 'Corona de locura', 2, 'Acción', 120, 'uno', 'aura', '#c04a5a', 'Lo hechizas y ataca a quien elijas. Repite la salvación cada turno.', save('wis', 'nada', conc(10, { condition: 'Hechizado', again: true, fail: 'ataca a quien elijas' })));
  S('latigazo-mental', 'Latigazo mental', 2, 'Acción', 60, 'uno', 'aura', '#c77dd1', 'Punzada psíquica; si falla, sabes dónde está.', save('wis', 'mitad', { damage: '3d8', damageType: 'psíquico', up: 1, concentration: false }));
  S('abrir', 'Abrir', 2, 'Acción', 60, 'yo', 'onda', '#d9c7a0', 'Abre una cerradura, un candado o una puerta trabada con un golpe que se oye a 300 pies.');
  S('levitar', 'Levitar', 2, 'Acción', 60, 'uno', 'aura', '#d8e8f0', 'Eleva hasta 20 pies a una criatura u objeto; si no quiere, salva con CON.', { concentration: true });
  S('trepar-cual-aracnido', 'Trepar cual arácnido', 2, 'Acción', 5, 'uno', 'aura', '#8a8a8a', 'Camina por paredes y techos durante 1 hora.', { concentration: true });
  S('ver-invisibilidad', 'Ver invisibilidad', 2, 'Acción', 0, 'yo', 'aura', '#c0d8ff', 'Ves lo invisible y el plano etéreo durante 1 hora.');
  S('zona-de-verdad', 'Zona de verdad', 2, 'Acción', 60, 'varios', 'onda', '#fff0b0', 'En 15 pies de radio nadie puede mentir a sabiendas si falla.', save('cha', 'nada', { radius: 15, fail: 'no puede mentir' }));
  S('paso-sin-rastro', 'Paso sin rastro', 2, 'Acción', 0, 'yo', 'aura', '#5a7a5a', '+10 a Sigilo para ti y tus aliados a 30 pies durante 1 hora.', { concentration: true });
  S('detectar-pensamientos', 'Detectar pensamientos', 2, 'Acción', 0, 'yo', 'aura', '#c79bff', 'Lees los pensamientos superficiales de quien elijas a 30 pies.', { concentration: true });
  S('localizar-objeto', 'Localizar objeto', 2, 'Acción', 0, 'yo', 'aura', '#ffe08a', 'Sientes la dirección de un objeto conocido a menos de 1000 pies.', { concentration: true });
  S('llama-permanente', 'Llama permanente', 2, 'Acción', 5, 'yo', 'aura', '#ffb04a', 'Un objeto arde sin calor y alumbra como una antorcha para siempre.');
  S('cerradura-arcana', 'Cerradura arcana', 2, 'Acción', 5, 'yo', 'aura', '#b79bff', 'Sella una puerta o cofre: +10 a la CD para forzarla.');
  S('augurio', 'Augurio', 2, '1 minuto', 0, 'yo', 'aura', '#fff0b0', 'Un presagio sobre lo que harás en la próxima media hora. Ritual.');

  // ---------- Nivel 3 ----------
  S('miedo', 'Miedo', 3, 'Acción', 5, 'varios', 'onda', '#5a4a6a', 'Cono de 30 pies: quien falla suelta lo que lleva y huye.', save('wis', 'nada', conc(10, { condition: 'Asustado', fail: 'suelta lo que lleva y huye' })));
  S('lanzar-maldicion', 'Lanzar maldición', 3, 'Acción', 5, 'uno', 'aura', '#7a3a6a', 'Maldito: tus ataques y conjuros le hacen 1d8 necrótico más.', save('wis', 'nada', conc(10, { condition: 'Maldito', mark: '1d8' })));
  S('baliza-de-esperanza', 'Baliza de esperanza', 3, 'Acción', 30, 'varios', 'aura', '#ffe9a8', 'Ventaja en salvaciones de SAB y de muerte, y reciben la curación al máximo.', conc(10, { max: 6, condition: 'Esperanzado' }));
  S('manto-del-cruzado', 'Manto del cruzado', 3, 'Acción', 30, 'varios', 'aura', '#ffe28a', 'Tú y los aliados que elijas suman 1d4 radiante a sus golpes con arma.', conc(10, { max: 8, condition: 'Favor divino' }));
  S('tormenta-de-aguanieve', 'Tormenta de aguanieve', 3, 'Acción', 150, 'varios', 'onda', '#c8dce8', 'Aguanieve en 40 pies de radio: tapa la vista, terreno difícil, y DES o al suelo.', save('dex', 'nada', conc(10, { condition: 'Derribado', radius: 40, ...zone(['entrar', 'inicio'], { hard: true, dark: true }) })));
  S('muro-de-viento', 'Muro de viento', 3, 'Acción', 120, 'varios', 'onda', '#d8e8f0', 'Muro de 50 pies que desvía flechas y golpea al aparecer.', save('str', 'mitad', conc(10, { damage: '3d8', damageType: 'contundente', ...zone(['lanzar']) })));
  S('tierra-en-erupcion', 'Tierra en erupción', 3, 'Acción', 120, 'varios', 'onda', '#a07a4a', 'La tierra revienta en un cubo de 20 pies y queda como terreno difícil.', save('dex', 'mitad', { damage: '3d12', damageType: 'contundente', up: 1, rounds: 100, ...zone(['lanzar'], { hard: true }) }));
  S('castigo-cegador', 'Castigo cegador', 3, 'Adicional', 0, 'yo', 'aura', '#fff6c0', 'Tu próximo golpe suma 3d8 radiante; CON o queda cegado.', smite('3d8', 'radiante', { save: 'con', condition: 'Cegado', again: true }));
  S('quitar-maldicion', 'Quitar maldición', 3, 'Acción', 5, 'uno', 'aura', '#fff0b0', 'Termina las maldiciones sobre quien toques.', { cures: ['Maldito', 'Marcado'] });
  S('parpadeo', 'Parpadeo', 3, 'Acción', 0, 'yo', 'aura', '#b79bff', 'Al final de cada turno tiras 1d20: con 11 o más pasas al plano etéreo hasta el siguiente.');
  S('luz-del-dia', 'Luz del día', 3, 'Acción', 60, 'yo', 'onda', '#fff6c0', 'Luz brillante en 60 pies de radio durante 1 hora.');
  S('proteccion-contra-la-energia', 'Protección contra la energía', 3, 'Acción', 5, 'uno', 'aura', '#8fe0d0', 'Resistencia a ácido, frío, fuego, relámpago o trueno.', { concentration: true });
  S('forma-gaseosa', 'Forma gaseosa', 3, 'Acción', 5, 'uno', 'aura', '#d0dce0', 'Se vuelve niebla: vuela 10 pies y pasa por rendijas.', { concentration: true });
  S('hablar-con-los-muertos', 'Hablar con los muertos', 3, 'Acción', 10, 'yo', 'aura', '#8fd0b8', 'Un cadáver contesta hasta cinco preguntas.');
  S('clarividencia', 'Clarividencia', 3, '1 minuto', 0, 'yo', 'aura', '#c0d8ff', 'Ves u oyes un lugar conocido a menos de una milla.', { concentration: true });
  S('respirar-bajo-el-agua', 'Respirar bajo el agua', 3, 'Acción', 30, 'varios', 'aura', '#6fb8e8', 'Hasta diez criaturas respiran agua durante 24 horas. Ritual.', { max: 10 });
  S('don-de-lenguas', 'Don de lenguas', 3, 'Acción', 5, 'uno', 'aura', '#c0d8ff', 'Entiende y habla cualquier idioma durante 1 hora.');
  S('crear-comida-y-agua', 'Crear comida y agua', 3, 'Acción', 30, 'yo', 'aura', '#e8d8b0', 'Alimento para quince personas durante un día.');
  S('imagen-mayor', 'Imagen mayor', 3, 'Acción', 120, 'yo', 'aura', '#c79bff', 'Ilusión con sonido, olor y temperatura en un cubo de 20 pies.', { concentration: true });

  // ---------- Nivel 4 ----------
  S('puerta-dimensional', 'Puerta dimensional', 4, 'Acción', 500, 'varios', 'aura', '#7a6ad0', 'Te teletransportas hasta 500 pies, aunque no veas el lugar.', { teleport: true, unseen: true });
  S('piel-de-piedra', 'Piel de piedra', 4, 'Acción', 5, 'uno', 'aura', '#a8a29a', 'Resistencia a golpes, cortes y perforaciones durante 1 hora.', conc(600, { condition: 'Piel pétrea' }));
  S('tentaculos-negros', 'Tentáculos negros', 4, 'Acción', 90, 'varios', 'onda', '#3a2a4a', 'Tentáculos en un cuadrado de 20 pies: golpean y apresan a quien entra o empieza su turno.', save('dex', 'nada', conc(10, { damage: '3d6', damageType: 'contundente', condition: 'Apresado', ...zone(['lanzar', 'entrar', 'inicio'], { hard: true }) })));
  S('confusion', 'Confusión', 4, 'Acción', 90, 'varios', 'onda', '#e0a0ff', 'En 10 pies de radio: cada turno tiran 1d10 y a veces no pueden actuar.', save('wis', 'nada', conc(10, { condition: 'Confundido', again: true, radius: 10 })));
  S('guarda-contra-la-muerte', 'Guarda contra la muerte', 4, 'Acción', 5, 'uno', 'aura', '#fff0b0', 'La primera vez que caería a 0 PG se queda en 1.', { condition: 'Guarda mortal', rounds: 4800 });
  S('libertad-de-movimiento', 'Libertad de movimiento', 4, 'Acción', 5, 'uno', 'aura', '#a8e0d0', 'La magia no lo frena, paraliza ni apresa.', { condition: 'Libre', rounds: 600 });
  S('asesino-fantasmal', 'Asesino fantasmal', 4, 'Acción', 120, 'uno', 'aura', '#4a3a6a', 'Una pesadilla a su medida: asustado, y 4d10 psíquico cada turno que falle.', save('wis', 'nada', conc(10, { condition: 'Asustado', again: true, burns: '4d10', damageType: 'psíquico' })));
  S('escudo-de-fuego', 'Escudo de fuego', 4, 'Acción', 0, 'yo', 'aura', '#ff9a3a', 'Llamas que te rodean: quien te golpee cuerpo a cuerpo recibe 2d8 de fuego.', { thorns: '2d8', damageType: 'fuego', condition: 'Escudo de fuego', rounds: 100 });
  S('esfera-vitriolica', 'Esfera vitriólica', 4, 'Acción', 150, 'varios', 'onda', '#a8d83a', 'Ácido en 20 pies de radio.', save('dex', 'mitad', { damage: '10d4', damageType: 'ácido', up: 2, radius: 20 }));
  S('guardian-de-la-fe', 'Guardián de la fe', 4, 'Acción', 30, 'varios', 'onda', '#ffe9a8', 'Un guardián espectral castiga a los enemigos a 10 pies de él.', save('dex', 'mitad', { damage: '20', damageType: 'radiante', radius: 10, rounds: 4800, ...zone(['entrar', 'inicio'], { foes: true }) }));
  S('castigo-aturdidor', 'Castigo aturdidor', 4, 'Adicional', 0, 'yo', 'aura', '#c77dd1', 'Tu próximo golpe suma 4d6 psíquico; SAB o queda aturdido 1 turno.', smite('4d6', 'psíquico', { save: 'wis', condition: 'Aturdido', rounds: 1 }));
  S('polimorfar', 'Polimorfar', 4, 'Acción', 60, 'uno', 'aura', '#a8d870', 'Lo conviertes en una bestia de VD igual o menor a su nivel; si no quiere, salva con SAB.', { concentration: true });
  S('ojo-arcano', 'Ojo arcano', 4, 'Acción', 30, 'yo', 'aura', '#b79bff', 'Un ojo invisible explora por ti a 30 pies por turno.', { concentration: true });
  S('localizar-criatura', 'Localizar criatura', 4, 'Acción', 0, 'yo', 'aura', '#ffe08a', 'Sientes la dirección de una criatura conocida a menos de 1000 pies.', { concentration: true });
  S('moldear-la-piedra', 'Moldear la piedra', 4, 'Acción', 5, 'yo', 'aura', '#a8a29a', 'Das forma a un bloque de piedra de 5 pies: una puerta, un arma, un hueco.');

  // ---------- Nivel 5 ----------
  S('inmovilizar-monstruo', 'Inmovilizar monstruo', 5, 'Acción', 90, 'varios', 'aura', '#8ab0ff', 'Paraliza a cualquier criatura que no sea un muerto viviente. Repite la salvación cada turno.', save('wis', 'nada', conc(10, { max: 1, maxUp: 1, condition: 'Paralizado', again: true })));
  S('dominar-persona', 'Dominar persona', 5, 'Acción', 60, 'uno', 'aura', '#ff7fb0', 'Un humanoide obedece tus órdenes.', save('wis', 'nada', conc(10, { condition: 'Hechizado', fail: 'obedece tus órdenes' })));
  S('restablecimiento-mayor', 'Restablecimiento mayor', 5, 'Acción', 5, 'uno', 'aura', '#fff0b0', 'Quita un hechizo, petrificación, maldición, parálisis, aturdimiento o agotamiento.', { cures: ['Petrificado', 'Hechizado', 'Paralizado', 'Aturdido', 'Maldito', 'Agotamiento', 'Cegado', 'Ensordecido', 'Envenenado'] });
  S('inmolacion', 'Inmolación', 5, 'Acción', 90, 'uno', 'proyectil', '#ff5a1f', 'Arde: 8d6, y 4d6 más al final de cada turno hasta que supere la salvación.', save('dex', 'mitad', conc(10, { damage: '8d6', damageType: 'fuego', up: 1, condition: 'En llamas', again: true, burns: '4d6' })));
  S('estatica-sinaptica', 'Estática sináptica', 5, 'Acción', 120, 'varios', 'onda', '#c77dd1', 'Energía psíquica en 20 pies de radio.', save('int', 'mitad', { damage: '8d6', damageType: 'psíquico', radius: 20 }));
  S('amanecer', 'Amanecer', 5, 'Acción', 60, 'varios', 'onda', '#ffe28a', 'Luz solar en 30 pies de radio que quema al aparecer y al terminar el turno dentro.', save('con', 'mitad', conc(10, { damage: '4d10', damageType: 'radiante', radius: 30, ...zone(['lanzar', 'fin']) })));
  S('contagio', 'Contagio', 5, 'Acción', 5, 'uno', 'aura', '#8a9a3a', 'Ataque de toque que envenena y puede dejar una enfermedad.', { attack: true, condition: 'Envenenado', rounds: 100 });
  S('castigo-desterrador', 'Castigo desterrador', 5, 'Adicional', 0, 'yo', 'aura', '#b79bff', 'Tu próximo golpe suma 5d10 de fuerza; si queda con 50 PG o menos, lo destierra.', smite('5d10', 'fuerza', { condition: 'Desterrado', limit: 50 }));
  S('alzar-a-los-muertos', 'Alzar a los muertos', 5, '1 minuto', 5, 'uno', 'aura', '#fff0b0', 'Devuelve la vida a quien murió hace menos de 10 días. Tarda 1 hora y gasta un diamante de 500 po.', { special: 'revivir' });
  S('muro-de-fuerza', 'Muro de fuerza', 5, 'Acción', 120, 'yo', 'onda', '#b79bff', 'Un muro invisible que nada atraviesa durante 10 minutos.', { concentration: true });
  S('telequinesis', 'Telequinesis', 5, 'Acción', 60, 'uno', 'aura', '#b79bff', 'Mueves 30 pies por turno a una criatura u objeto: tu prueba contra su FUE.', { concentration: true });
  S('escudrinar', 'Escudriñar', 5, '1 minuto', 0, 'yo', 'aura', '#c0d8ff', 'Ves y oyes a una criatura en cualquier lugar si falla SAB.', { concentration: true });
  S('comunion', 'Comunión', 5, '1 minuto', 0, 'yo', 'aura', '#fff0b0', 'Tres preguntas de sí o no a tu deidad. Ritual.');
  S('circulo-de-teletransporte', 'Círculo de teletransporte', 5, '1 minuto', 10, 'yo', 'aura', '#7a6ad0', 'Abre un portal hacia un círculo permanente que conozcas.');

  // ---------- Nivel 6 ----------
  S('cadena-de-relampagos', 'Cadena de relámpagos', 6, 'Acción', 150, 'varios', 'proyectil', '#7fc4ff', 'Un rayo que salta hasta a cuatro objetivos.', save('dex', 'mitad', { max: 4, maxUp: 1, damage: '10d8', damageType: 'relámpago' }));
  S('circulo-de-la-muerte', 'Círculo de la muerte', 6, 'Acción', 150, 'varios', 'onda', '#4a3a5a', 'Energía negativa en 60 pies de radio.', save('con', 'mitad', { damage: '8d6', damageType: 'necrótico', up: 2, radius: 60 }));
  S('curar', 'Curar', 6, 'Acción', 60, 'uno', 'aura', '#8ff08f', 'Recupera 70 PG (10 más por nivel) y termina ceguera, sordera y enfermedad.', { heal: true, plain: true, damage: '70', up: 10 });
  S('danar', 'Dañar', 6, 'Acción', 60, 'uno', 'aura', '#7a3a4a', 'Una enfermedad virulenta.', save('con', 'mitad', { damage: '14d6', damageType: 'necrótico' }));
  S('rayo-solar', 'Rayo solar', 6, 'Acción', 5, 'varios', 'onda', '#fff0a0', 'Luz en línea de 60 pies que daña y ciega. Puedes repetirlo cada turno.', save('con', 'mitad', conc(10, { damage: '6d8', damageType: 'radiante', condition: 'Cegado', again: true, use: { cost: 'accion', kind: 'repetir', range: 60, label: 'Otro rayo solar' } })));
  S('barrera-de-cuchillas', 'Barrera de cuchillas', 6, 'Acción', 90, 'varios', 'onda', '#cfd6e0', 'Muro de 100 pies de filos: corta al cruzarlo o empezar el turno dentro.', save('dex', 'mitad', conc(100, { damage: '6d10', damageType: 'cortante', ...zone(['lanzar', 'entrar', 'inicio'], { hard: true }) })));
  S('muro-de-hielo', 'Muro de hielo', 6, 'Acción', 120, 'varios', 'onda', '#b8ecff', 'Muro de 60 pies de hielo que golpea al aparecer.', save('dex', 'mitad', conc(100, { damage: '10d6', damageType: 'frío', up: 2, ...zone(['lanzar']) })));
  S('esfera-congelante', 'Esfera congelante', 6, 'Acción', 300, 'varios', 'onda', '#9fe4ff', 'Frío en 60 pies de radio.', save('con', 'mitad', { damage: '10d6', damageType: 'frío', up: 1, radius: 60 }));
  S('sugestion-en-masa', 'Sugestión en masa', 6, 'Acción', 60, 'varios', 'aura', '#ff9fc4', 'Hasta doce criaturas siguen una sugerencia durante 24 horas.', save('wis', 'nada', { max: 12, condition: 'Hechizado', fail: 'acepta la sugerencia' }));
  S('mirada-penetrante', 'Mirada penetrante', 6, 'Acción', 60, 'uno', 'aura', '#5a3a6a', 'Tu mirada lo aterra. Puedes repetirla cada turno.', save('wis', 'nada', conc(10, { condition: 'Asustado', again: true, use: { cost: 'accion', kind: 'repetir', range: 60, label: 'Mirar a otro' } })));
  S('festin-de-heroes', 'Festín de héroes', 6, '1 minuto', 30, 'yo', 'aura', '#ffd36b', 'Tras 1 hora de banquete: 2d10 PG máximos, inmunes a veneno y miedo por un día.');
  S('vision-verdadera', 'Visión verdadera', 6, 'Acción', 5, 'uno', 'aura', '#c0d8ff', 'Ve en la oscuridad, lo invisible, las ilusiones y las formas reales durante 1 hora.', { condition: 'Visión nocturna', rounds: 600 });
  S('globo-de-invulnerabilidad', 'Globo de invulnerabilidad', 6, 'Acción', 0, 'yo', 'aura', '#d8e0ff', 'Los conjuros de nivel 5 o menos no entran en 10 pies a tu alrededor.', { concentration: true });

  // ---------- Nivel 7 ----------
  S('bola-de-fuego-retardada', 'Bola de fuego retardada', 7, 'Acción', 150, 'varios', 'onda', '#ff6a1f', 'Explota en 20 pies de radio cuando quieras; cada turno que esperas suma 1d6.', save('dex', 'mitad', { damage: '12d6', damageType: 'fuego', up: 1, radius: 20 }));
  S('tormenta-de-fuego', 'Tormenta de fuego', 7, 'Acción', 150, 'varios', 'onda', '#ff5a1f', 'Cubo de 30 pies de llamas que moldeas a tu gusto.', save('dex', 'mitad', { damage: '7d10', damageType: 'fuego' }));
  S('rociada-prismatica', 'Rociada prismática', 7, 'Acción', 5, 'varios', 'onda', '#e0a0ff', 'Cono de 60 pies de siete colores: 10d6 de un tipo al azar.', save('dex', 'mitad', { damage: '10d6', damageType: 'fuerza' }));
  S('espada-arcana', 'Espada arcana', 7, 'Acción', 60, 'uno', 'proyectil', '#b79bff', 'Una espada de fuerza ataca por ti: otra vez cada turno como acción adicional.', conc(10, { attack: true, damage: '3d10', damageType: 'fuerza', use: { cost: 'adicional', kind: 'repetir', range: 60, label: 'Atacar con la espada' } }));
  S('regenerar', 'Regenerar', 7, '1 minuto', 5, 'uno', 'aura', '#8ff08f', 'Recupera 4d8 + 15 PG, y 1 por turno durante 1 hora.', { heal: true, plain: true, damage: '4d8+15' });
  S('resurreccion', 'Resurrección', 7, '1 minuto', 5, 'uno', 'aura', '#fff0b0', 'Devuelve la vida a quien murió hace menos de un siglo. Tarda 1 hora.', { special: 'revivir' });
  S('invertir-la-gravedad', 'Invertir la gravedad', 7, 'Acción', 100, 'varios', 'onda', '#a0a8ff', 'Todo cae hacia arriba en 50 pies de radio.', save('dex', 'nada', { concentration: true, radius: 50, fail: 'cae hacia arriba' }));
  S('teletransporte', 'Teletransporte', 7, 'Acción', 10, 'varios', 'aura', '#7a6ad0', 'Tú y hasta ocho criaturas viajan a cualquier lugar que conozcas.', { max: 8 });
  S('desplazamiento-entre-planos', 'Desplazamiento entre planos', 7, 'Acción', 5, 'varios', 'aura', '#7a6ad0', 'Tú y hasta ocho criaturas pasan a otro plano.', { max: 8 });

  // ---------- Nivel 8 ----------
  S('explosion-solar', 'Explosión solar', 8, 'Acción', 150, 'varios', 'onda', '#fff0a0', 'Luz cegadora en 60 pies de radio.', save('con', 'mitad', { damage: '12d6', damageType: 'radiante', condition: 'Cegado', again: true, rounds: 10, radius: 60 }));
  S('palabra-de-poder-aturdir', 'Palabra de poder: aturdir', 8, 'Acción', 60, 'uno', 'aura', '#ffd36b', 'Aturde sin salvación a quien tenga 150 PG o menos. Repite CON al final de cada turno.', { limit: 150, save: 'con', condition: 'Aturdido', again: true, rounds: 100 });
  S('nube-incendiaria', 'Nube incendiaria', 8, 'Acción', 150, 'varios', 'onda', '#ff7a3a', 'Humo y brasas en 20 pies de radio.', save('dex', 'mitad', conc(10, { damage: '10d8', damageType: 'fuego', radius: 20, ...zone(['lanzar', 'entrar', 'fin'], { dark: true }) })));
  S('terremoto', 'Terremoto', 8, 'Acción', 500, 'varios', 'onda', '#8a6a4a', 'La tierra tiembla en 100 pies de radio: terreno difícil y al suelo.', save('dex', 'nada', conc(10, { condition: 'Derribado', radius: 100, ...zone(['lanzar', 'fin'], { hard: true }) })));
  S('marchitamiento-horrible', 'Marchitamiento horrible', 8, 'Acción', 150, 'varios', 'onda', '#8a7a5a', 'Seca todo en un cubo de 30 pies.', save('con', 'mitad', { damage: '12d8', damageType: 'necrótico' }));
  S('dominar-monstruo', 'Dominar monstruo', 8, 'Acción', 60, 'uno', 'aura', '#ff7fb0', 'Cualquier criatura obedece tus órdenes.', save('wis', 'nada', conc(600, { condition: 'Hechizado', fail: 'obedece tus órdenes' })));
  S('mente-en-blanco', 'Mente en blanco', 8, 'Acción', 5, 'uno', 'aura', '#e0e8ff', 'Inmune a daño psíquico, a ser hechizado y a que lean su mente durante 24 horas.');

  // ---------- Nivel 9 ----------
  S('lluvia-de-meteoros', 'Lluvia de meteoros', 9, 'Acción', 5000, 'varios', 'onda', '#ff5a1f', 'Meteoros en 40 pies de radio: mitad fuego, mitad golpe.', save('dex', 'mitad', { damage: '40d6', damageType: 'fuego', radius: 40 }));
  S('palabra-de-poder-matar', 'Palabra de poder: matar', 9, 'Acción', 60, 'uno', 'aura', '#c03a3a', 'Muere al instante quien tenga 100 PG o menos.', { limit: 100, kills: true });
  S('palabra-de-poder-sanar', 'Palabra de poder: sanar', 9, 'Acción', 5, 'uno', 'aura', '#8ff08f', 'Recupera todos sus PG.', { heal: true, plain: true, damage: '999' });
  S('prevision', 'Previsión', 9, '1 minuto', 5, 'uno', 'aura', '#c0d8ff', 'Ventaja en todo, y todos lo atacan con desventaja durante 8 horas.', { condition: 'Previsión', rounds: 4800 });
  S('detener-el-tiempo', 'Detener el tiempo', 9, 'Acción', 0, 'yo', 'aura', '#d8e0ff', 'Tienes 1d4 + 1 turnos seguidos mientras los demás están quietos.');
  S('deseo', 'Deseo', 9, 'Acción', 0, 'yo', 'aura', '#ffd36b', 'Repite cualquier conjuro de nivel 8 o menos, o pide algo mayor con riesgo.');
}
