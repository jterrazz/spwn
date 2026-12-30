import { over } from '../../composition.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';
import type { Asking } from '../../internal/application/bounded.ts';
import type { Tart } from '../../internal/infrastructure/tart/tart.ts';
import type { Technology } from './technology.adapter.ts';

// value: the hypervisor over a technology on fakes, which a neighbour's proofs import, asking as it ships unless told.
export function fake(technology: Tart | Technology, asking?: Asking): Hypervisor {
    return over(technology, { asking });
}
