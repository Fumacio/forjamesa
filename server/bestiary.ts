// Carga el bestiario completo del SRD en el servidor.
import more from '../shared/srdMore.json' with { type: 'json' };
import type { Monster } from '../shared/types.ts';
import { addSrd } from '../shared/srd.ts';

addSrd(more as Monster[]);
