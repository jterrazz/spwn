import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, line } from './bench.ts';

// value: an engine whose fleet was told, so the adapter knows this device and its machines.
export function told(): { readonly engine: ReturnType<typeof holding>; readonly fleet: Fleet } {
    const engine = holding();
    const fleet = engineFleet({ timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
    return { engine, fleet };
}
