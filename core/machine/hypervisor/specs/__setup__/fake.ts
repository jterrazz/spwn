import { over } from '../../composition.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';
import type { Technology } from '../hypervisor/__setup__/technology.adapter.ts';

// value: the hypervisor over a technology held in memory, as the bricks above it are proved on: what Go's
// `hypervisorfake.Hypervisor{Technology: technology}` was.
export function fake(technology: Technology): Hypervisor {
    return over(technology);
}
