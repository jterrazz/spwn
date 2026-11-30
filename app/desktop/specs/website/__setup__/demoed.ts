import type { Engine } from '../../../src/application/gateway/engine.ts';
import { contributions } from '../../../src/composition/contributions.generated.ts';
import { demoEngine } from '../../../src/infrastructure/outbound/demo/demo.ts';
import type { Variant } from '../../../src/infrastructure/outbound/demo/variant.ts';
import { STAND_INS } from './stand-ins.ts';

/** The demo, in the variant asked, with the extensions of the program and what stands in for their pages. */
export function demoed(variant: Variant, allow: () => void): Engine {
    return demoEngine(variant, contributions, STAND_INS, allow);
}
