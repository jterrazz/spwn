import { over } from '../../composition.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';
import type { Tart } from '../../internal/infrastructure/tart/tart.ts';
import type { Technology } from './technology.adapter.ts';

// value: the hypervisor over a technology on fakes, which a neighbour's proofs import.
export function fake(technology: Tart | Technology): Hypervisor {
    return over(technology);
}
