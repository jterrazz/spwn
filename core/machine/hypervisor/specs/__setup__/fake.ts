import { over } from '../../composition.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';
import type { Technology } from '../../internal/application/gateway/technology.ts';

// value: the hypervisor over a technology on fakes, which a neighbour's proofs import.
export function fake(technology: Technology): Hypervisor {
    return over(technology);
}
