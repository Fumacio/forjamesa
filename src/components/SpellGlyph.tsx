// Sello de cada conjuro: un dibujo según lo que hace, del color del conjuro.
import type { Spell } from '../../shared/spells.ts';

export const GLYPHS: Record<string, string> = {
  fuego: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-2 2-5 1-9z',
  frío: 'M11 2h2v5l3-3 1.4 1.4L13 9.8V11h1.2l4.4-4.4L20 8l-3 3h5v2h-5l3 3-1.4 1.4L14.200 13H13v1.200l4.400 4.400L16 20l-3-3v5h-2v-5l-3 3-1.400-1.400L11 14.200V13H9.800l-4.400 4.400L4 16l3-3H2v-2h5L4 8l1.400-1.400L9.800 11H11V9.800L6.600 5.400 8 4l3 3z',
  relámpago: 'M14 1 4 14h6l-2 9L20 9h-7z',
  trueno: 'M4 8v8h4l5 4V4L8 8zM16 8a5 5 0 0 1 0 8v-2a3 3 0 0 0 0-4zM18 4a9 9 0 0 1 0 16v-2a7 7 0 0 0 0-12z',
  ácido: 'M12 2c4 6 6 9 6 12.500a6 6 0 0 1-12 0C6 11 8 8 12 2zm-3 12a3 3 0 0 0 3 4v-1.500A2 2 0 0 1 10.500 14z',
  veneno: 'M12 2a8 8 0 0 0-5 14v4h3v-2h1v2h2v-2h1v2h3v-4a8 8 0 0 0-5-14zM8.500 9a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600zm7 0a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600z',
  radiante: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4 5.400 5.400 4l2.800 2.800-1.400 1.400zM15.800 17.200l1.400-1.400L20 18.600 18.600 20zM18.600 4 20 5.400l-2.800 2.800-1.400-1.400zM6.800 15.800l1.400 1.400L5.400 20 4 18.600z',
  psíquico: 'M12 5c5 0 8.500 4 10 7-1.500 3-5 7-10 7S3.500 15 2 12c1.500-3 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  fuerza: 'M12 1l3 7.500L23 12l-8 3.500L12 23l-3-7.500L1 12l8-3.500z',
  filo: 'M20 2 9 13l2 2L22 4V2zM7 13l4 4-2 2-1.500-1.500L4 21l-1-1 3.500-3.500L5 15z',
  cura: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  escudo: 'M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z',
  bestia: 'M12 11c3 0 6 3.500 6 6.500 0 2-1.500 3-3 3s-2-.700-3-.700-1.500.700-3 .700-3-1-3-3C6 14.500 9 11 12 11zM5 8.500a2 2.500 0 1 1 0 5 2 2.500 0 0 1 0-5zM19 8.500a2 2.500 0 1 1 0 5 2 2.500 0 0 1 0-5zM9 3a2 2.800 0 1 1 0 5.600A2 2.800 0 0 1 9 3zM15 3a2 2.800 0 1 1 0 5.600A2 2.800 0 0 1 15 3z',
  portal: 'M12 2a7 10 0 1 1 0 20 7 10 0 0 1 0-20zm0 2.500a4.500 7.500 0 1 0 0 15 4.500 7.500 0 0 0 0-15zM12 8l4 4-4 4v-3H9v-2h3z',
  niebla: 'M7 18a5 5 0 0 1-.500-10A6 6 0 0 1 18 9a4.500 4.500 0 0 1 0 9z',
  cadena: 'M8 7h4v2H8a3 3 0 0 0 0 6h4v2H8A5 5 0 0 1 8 7zm4 0h4a5 5 0 0 1 0 10h-4v-2h4a3 3 0 0 0 0-6h-4zM8 11h8v2H8z',
  runa: 'M12 2 22 12 12 22 2 12zm0 3.500L5.500 12l6.500 6.500 6.500-6.500zM12 8l4 4-4 4-4-4z',
};
const TYPE: Record<string, string> = { necrótico: 'veneno', cortante: 'filo', perforante: 'filo', contundente: 'filo' };

export function glyphOf(s: Pick<Spell, 'damageType' | 'heal' | 'summon' | 'teleport' | 'zone' | 'condition' | 'save' | 'fx' | 'special' | 'id'>): string {
  if (/^(arma-|espada-|filo-)/.test(s.id)) return 'filo';
  if (s.summon) return 'bestia';
  if (s.teleport) return 'portal';
  if (s.heal || s.special === 'revivir' || s.special === 'estabilizar') return 'cura';
  if (s.damageType) return TYPE[s.damageType] ?? (GLYPHS[s.damageType] ? s.damageType : 'fuerza');
  if (s.zone) return 'niebla';
  if (s.save) return 'cadena';
  if (s.condition || s.fx === 'aura') return 'escudo';
  return 'runa';
}

export default function SpellGlyph({ spell }: { spell: Spell }) {
  return (
    <span className="spell-glyph" style={{ ['--spell' as string]: spell.color }} aria-hidden>
      <svg viewBox="0 0 24 24">
        <path d={GLYPHS[glyphOf(spell)]} fillRule="evenodd" />
      </svg>
    </span>
  );
}
