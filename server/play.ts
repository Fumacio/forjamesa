// Acciones que se pueden quedar en pausa por una reacción. Cuando hay que preguntar, la mesa vuelve a como estaba y se
// guarda la acción con los dados que ya salieron; al contestar se repite igual, pero con la respuesta.
import { nanoid } from 'nanoid';
import type { Action, Campaign, ChatMessage, Pending, ReactionAsk } from '../shared/types.ts';
import type { Rng } from '../shared/dice.ts';
import { limited, whyNot } from '../shared/turns.ts';
import type { Ask } from './combat.ts';
import { resetPops } from './pops.ts';

export const PAUSABLE = new Set<Action['type']>(['turn/attack', 'turn/act', 'token/move', 'spell/cast', 'feature/use', 'effect/use', 'combat/next', 'token/damage']);
const SECONDS = 45;

class Paused extends Error {
  ask: Ask;
  constructor(ask: Ask) {
    super('en pausa');
    this.ask = ask;
  }
}

type Run = Pick<Pending, 'action' | 'actor' | 'answers' | 'rolls'>;
let session: { answers: (string | null)[]; n: number } | null = null;

export function askReaction(c: Campaign, q: Ask): string | null {
  if (!session || !q.options.length) return null;
  if (!q.free && (!limited(c, q.t) || whyNot(c, q.t, 'reaccion'))) return null;
  const valid = (id: string | null) => (q.options.some((o) => o.id === id) ? id : null);
  const i = session.n++;
  if (i < session.answers.length) return valid(session.answers[i]);
  const pref = q.t.auto?.[q.key];
  if (!pref) throw new Paused(q);
  const said = pref === 'siempre' ? q.options[0].id : null;
  session.answers.push(said);
  return said;
}

/** Copia de lo que una acción de juego puede tocar, y cómo volver a ella sin cambiar los objetos de sitio. */
function keep(c: Campaign) {
  const lists = { tokens: c.tokens, characters: c.characters };
  const old = JSON.stringify([c.tokens, c.characters, c.combat, c.effects ?? null]);
  const chat = [...c.chat] as ChatMessage[];
  return () => {
    const [tokens, characters, combat, effects] = JSON.parse(old);
    const back = <T extends { id: string }>(now: T[], was: T[]) =>
      was.map((w) => {
        const o = now.find((x) => x.id === w.id);
        if (!o) return w;
        for (const k of Object.keys(o)) delete (o as unknown as Record<string, unknown>)[k];
        return Object.assign(o, w);
      });
    c.tokens = back(lists.tokens, tokens);
    c.characters = back(lists.characters, characters);
    c.combat = combat;
    if (effects) c.effects = effects;
    else delete c.effects;
    c.chat = chat;
  };
}

/** Ejecuta la acción; si alguien puede reaccionar, la deja en pausa en `c.pending`. */
export function play(c: Campaign, p: Run, rng: Rng, run: (c: Campaign, a: Action, actor: Pending['actor'], rng: Rng) => boolean): boolean {
  const restore = keep(c);
  const rolls = [...p.rolls];
  let i = 0;
  const dice: Rng = (sides) => {
    if (i < rolls.length && rolls[i][0] === sides) return rolls[i++][1];
    rolls.length = i;
    const n = rng(sides);
    rolls.push([sides, n]);
    i++;
    return n;
  };
  session = { answers: [...p.answers], n: 0 };
  try {
    const done = run(c, p.action, p.actor, dice);
    delete c.pending;
    return done;
  } catch (e) {
    restore();
    resetPops();
    delete c.pending;
    if (!(e instanceof Paused)) throw e;
    const { t, key, title, text, options, free } = e.ask;
    c.pending = {
      id: nanoid(8), key, tokenId: t.id, name: t.name, color: t.color, owner: t.owner, hidden: t.hidden || undefined, title, text, options, free, seconds: SECONDS,
      action: p.action, actor: p.actor, who: p.actor.name, answers: session.answers, rolls,
    };
    return true;
  } finally {
    session = null;
  }
}

/** Lo que ve cada uno de la pregunta pendiente. */
export function askFor(p: Pending | undefined, actor: { name: string; isGm: boolean }): ReactionAsk | undefined {
  if (!p) return undefined;
  const mine = actor.isGm ? p.owner === '' : p.owner.toLowerCase() === actor.name.toLowerCase();
  const { id, key, name, color, seconds, tokenId, title, text, options, free } = p;
  if (mine || actor.isGm) return { id, key, name, color, seconds, tokenId, title, text, options, free, mine };
  return { id, key: '', name: p.owner && !p.hidden ? name : 'el DM', color, seconds, mine };
}
