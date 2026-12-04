// Skins de dados: colores y acabado. Las usa el cliente para dibujar los dados
// y el servidor para validar la skin que acompaña a cada tirada.

export interface DiceSkin {
  id: string;
  name: string;
  face: string; // color del cuerpo
  ink: string; // color de los números
  edge: string;
  roughness: number;
  metalness: number;
  opacity?: number; // < 1: translúcido (gemas)
}

export const DICE_SKINS: DiceSkin[] = [
  { id: 'marfil', name: 'Marfil', face: '#efe4c8', ink: '#3a2a1d', edge: '#8a7556', roughness: 0.45, metalness: 0 },
  { id: 'obsidiana', name: 'Obsidiana', face: '#1d1a1f', ink: '#e3b45a', edge: '#5a4a2a', roughness: 0.18, metalness: 0.3 },
  { id: 'rubi', name: 'Rubí', face: '#a3141f', ink: '#fff1e0', edge: '#5a0a10', roughness: 0.12, metalness: 0.1, opacity: 0.9 },
  { id: 'zafiro', name: 'Zafiro', face: '#1d4fa3', ink: '#f3f7ff', edge: '#0d2a5a', roughness: 0.12, metalness: 0.1, opacity: 0.9 },
  { id: 'esmeralda', name: 'Esmeralda', face: '#11744a', ink: '#f3e6b0', edge: '#083d27', roughness: 0.14, metalness: 0.1, opacity: 0.9 },
  { id: 'amatista', name: 'Amatista', face: '#6b3fa0', ink: '#f6ecff', edge: '#351d55', roughness: 0.14, metalness: 0.1, opacity: 0.9 },
  { id: 'hueso', name: 'Hueso', face: '#d9ceb2', ink: '#6b1d14', edge: '#7a6a4e', roughness: 0.75, metalness: 0 },
  { id: 'oro', name: 'Oro', face: '#c9973a', ink: '#2a1a08', edge: '#6e4f14', roughness: 0.28, metalness: 0.85 },
];

export const skinById = (id?: string | null) => DICE_SKINS.find((s) => s.id === id) ?? DICE_SKINS[0];
