import { over } from '../../composition.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';
import type { Technology } from './technology.adapter.ts';

// value: the hypervisor over a technology held in memory, which a neighbour's proofs import.
export function fake(technology: Technology): Hypervisor {
    return over(technology);
}
