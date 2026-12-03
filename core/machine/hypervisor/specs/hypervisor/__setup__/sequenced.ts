import { over } from '../../../composition.ts';
import type { Hypervisor } from '../../../contract/hypervisor.ts';
import type { Technology } from './technology.adapter.ts';

// value: the hypervisor through its contract alone, its own sequence over a technology held in memory.
export function sequenced(technology: Technology): Hypervisor {
    return over(technology);
}
