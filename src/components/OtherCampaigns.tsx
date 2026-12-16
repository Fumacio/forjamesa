// Personajes guardados en las otras campañas del DM, agrupados por campaña, para traerlos a esta.
import { API_URL } from '../lib/api';
import { useEffect, useState } from 'react';
import type { CampaignView, Character } from '../../shared/types.ts';
import { knownCampaigns } from '../lib/session.ts';
import { gmFetch, type Dispatch } from '../lib/useCampaign.ts';
import { Avatar, classIcon } from './ui.tsx';
import { notify } from '../lib/dialogs.tsx';

interface Group {
  id: string;
  name: string;
  characters: Character[];
}

export default function OtherCampaigns({ state, dispatch, campaignId }: { state: CampaignView; dispatch: Dispatch; campaignId: string }) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  useEffect(() => {
    let alive = true;
    const mine = knownCampaigns().filter((k) => k.gmKey && k.id !== campaignId);
    Promise.all(
      mine.map(async (k) => {
        try {
          const r = await gmFetch(`${API_URL}/api/campaigns/${k.id}/characters`, k.gmKey!);
          const data = (await r.json()) as { name: string; characters: Character[] };
          return { id: k.id, name: data.name || k.name, characters: data.characters };
        } catch {
          return null; // campaña borrada o clave vieja
        }
      }),
    ).then((list) => alive && setGroups(list.filter((g): g is Group => !!g && g.characters.length > 0)));
    return () => {
      alive = false;
    };
  }, [campaignId]);

  if (!groups?.length) return null;
  const here = new Set(state.characters.map((c) => c.name.toLowerCase()));
  const bring = async (c: Character) => {
    if (await dispatch({ type: 'character/upsert', character: { ...c, id: '', hp: c.maxHp, tempHp: 0 } })) notify(`${c.name} ya está en esta campaña.`);
  };
  return (
    <div className="other-camps">
      <h4 className="char-group">De otras campañas</h4>
      {groups.map((g) => (
        <details key={g.id}>
          <summary>
            {g.name} <span className="muted small">({g.characters.length})</span>
          </summary>
          {g.characters.map((c) => (
            <div key={c.id} className="list-item other-char">
              <Avatar name={c.name} color={c.color} imageUrl={c.imageUrl} icon={classIcon(c.className)} size={32} />
              <div className="oc-text">
                <strong>{c.name}</strong>
                <div className="muted small">
                  {c.className} {c.level}
                  {c.player ? ` · ${c.player}` : ''}
                </div>
              </div>
              <button className="btn tiny" onClick={() => bring(c)} title={`Copiar a ${c.name} en esta campaña`}>
                {here.has(c.name.toLowerCase()) ? 'Traer otra copia' : 'Traer'}
              </button>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
