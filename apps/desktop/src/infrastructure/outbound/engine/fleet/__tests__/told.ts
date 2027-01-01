import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Visibility } from '../../visible.ts';
import type { Acts } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, line } from './bench.ts';

// value: an engine whose fleet was told, so the adapter knows this device and its machines.
export function told(
    visibility?: Visibility,
    acts?: Acts,
): {
    readonly engine: ReturnType<typeof holding>;
    readonly fleet: Fleet;
    readonly timer: ReturnType<typeof clock>;
} {
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({
        timer,
        ...(acts === undefined ? {} : { acts }),
        transport: engine.transport,
        ...(visibility === undefined ? {} : { visibility }),
    });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    return { engine, fleet, timer };
}

/** What an answer of the engine leads to, done: the ask of the machine after it included. */
export async function passed(): Promise<void> {
    for (let turn = 0; turn < 20; turn += 1) {
        await Promise.resolve();
    }
}
