import { over } from '../../../composition.ts';
import type { Hypervisor } from '../../../contract/hypervisor.ts';
import type { Technology } from './technology.adapter.ts';

// value: the hypervisor as a brick that needs it sees it, through its contract alone, over a technology held in
// memory: a start onto the network runs the brick's own sequence, its lockdown and its proof included.
export function sequenced(technology: Technology): Hypervisor {
    return over(technology);
}
