import type { Engine } from '../../../src/application/gateway/engine.ts';
import type { Shell } from '../../../src/application/gateway/shell.ts';
import { contributions } from '../../../src/composition/contributions.generated.ts';
import { demoEngine } from '../../../src/infrastructure/outbound/demo/demo.ts';
import type { Variant } from '../../../src/infrastructure/outbound/demo/variant.ts';
import { STAND_INS } from './stand-ins.ts';

/** The demo in the variant asked, with the program's extensions, their stand-ins, and what the shell hands it. */
export function demoed(variant: Variant, shell: Pick<Shell, 'allow' | 'mac'>): Engine {
    return demoEngine(variant, contributions, STAND_INS, shell);
}
