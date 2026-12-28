// En pantallas de celular la mesa muestra una vista por vez, con una barra abajo para cambiar.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAim } from './aim.ts';

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 700px), (max-height: 480px) and (max-width: 950px)');
const subscribe = (f: () => void) => {
  query?.addEventListener('change', f);
  return () => query?.removeEventListener('change', f);
};
export const useIsPhone = () => useSyncExternalStore(subscribe, () => !!query?.matches);

export type PhoneView = 'mapa' | 'turno' | 'dados' | 'fichas';

/** Vista elegida. Al apuntar un área salta al mapa para poder colocarla y, al terminar, vuelve a donde estaba. */
export function usePhoneView(last: string | null, chat: { id: string }[] = []) {
  const phone = useIsPhone();
  const [view, setView] = useState<PhoneView>('mapa');
  const aim = useAim();
  const placing = phone && !!aim?.area;
  const from = useRef<PhoneView | null>(null);
  useEffect(() => {
    if (placing) {
      setView((v) => {
        if (v !== 'mapa') from.current = v;
        return 'mapa';
      });
    } else if (from.current) {
      const back = from.current;
      from.current = null;
      setView(back);
    }
  }, [placing]);

  // Mensajes llegados mientras el chat no estaba a la vista. Se cuenta desde el último visto: el historial se recorta
  const seen = useRef<string | null>(null);
  if (view === 'dados' || seen.current === null) seen.current = last;
  const at = chat.findIndex((m) => m.id === seen.current);
  const unread = at < 0 ? 0 : chat.length - 1 - at;

  const choose = (v: PhoneView) => {
    from.current = null;
    setView(v);
  };
  return { phone, view, choose, aiming: !!aim, unread };
}
