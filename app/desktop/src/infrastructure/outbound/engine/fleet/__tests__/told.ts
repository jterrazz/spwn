import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Visibility } from '../../visible.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, line } from './bench.ts';

// value: an engine whose fleet was told, so the adapter knows this device and its machines.
export function told(visibility?: Visibility): {
    readonly engine: ReturnType<typeof holding>;
    readonly fleet: Fleet;
    readonly timer: ReturnType<typeof clock>;
} {
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({
        timer,
        transport: engine.transport,
        ...(visibility === undefined ? {} : { visibility }),
    });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    return { engine, fleet, timer };
}
