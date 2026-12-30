// Pestaña de favoritos: junta ataques, conjuros, rasgos y acciones marcados con la estrella.
import { useState } from 'react';
import type { CampaignView, Character, RollMode, Token } from '../../shared/types.ts';
import type { AttackOption } from '../../shared/turns.ts';
import type { Feature } from '../../shared/features.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { ActCard, ActPanel, AttackCard, attackKey, AttackPanel, FeatureCard, FeatureUse, type BasicAct } from './ActionPanels.tsx';
import { SpellCard, SpellCast } from './SpellBar.tsx';
import { knownSpells } from './SpellBook.tsx';

export default function FavTab({ state, character, token, attacks, features, acts, mode, whisper, dispatch, runAct, onRoll }: {
  state: CampaignView;
  character: Character;
  token?: Token;
  attacks: AttackOption[];
  features: Feature[];
  acts: BasicAct[];
  mode: RollMode;
  whisper: boolean;
  dispatch: Dispatch;
  runAct: (a: BasicAct, open: () => void) => void;
  onRoll: (a: AttackOption) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const spells = knownSpells(character);
  const find = (key: string) => ({
    attack: attacks.find((a) => attackKey(a) === key),
    spell: spells.find((k) => `s:${k.spell.id}` === key),
    feature: features.find((f) => `r:${f.id}` === key),
    act: token && acts.find((a) => `b:${a.id}` === key),
  });
  const onBack = () => setOpenKey(null);

  if (openKey) {
    const { attack, spell, feature, act } = find(openKey);
    if (attack && token) return <AttackPanel key={openKey} {...{ state, token, attack, mode, whisper, dispatch, onBack }} />;
    if (spell) return <SpellCast key={openKey} known={spell} {...{ state, dispatch, character, token, mode, whisper, onBack }} />;
    if (feature) return <FeatureUse key={openKey} {...{ state, character, token, feature, whisper, dispatch, onBack }} />;
    if (act && token) return <ActPanel key={openKey} {...{ state, token, act, whisper, dispatch, onBack }} />;
  }

  const cards = (character.favs ?? []).flatMap((key) => {
    const { attack, spell, feature, act } = find(key);
    const open = () => setOpenKey(key);
    if (attack) return [<AttackCard key={key} {...{ state, token, attack }} onClick={() => (token ? open() : onRoll(attack))} />];
    if (spell) return [<SpellCard key={key} {...{ state, character, token }} known={spell} onClick={open} />];
    if (feature) return [<FeatureCard key={key} {...{ state, character, token, feature }} onClick={open} />];
    if (act && token) return [<ActCard key={key} {...{ state, token, act }} onClick={() => runAct(act, open)} />];
    return []; // lo que ya no tiene no se muestra
  });
  return cards.length ? <div className="act-grid">{cards}</div> : <p className="muted small">Todavía no hay favoritos. Toca la ☆ de un ataque, conjuro, rasgo o acción para tenerlo acá.</p>;
}
