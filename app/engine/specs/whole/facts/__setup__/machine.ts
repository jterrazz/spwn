import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon } from '../../__setup__/homes.ts';
import { call, guests, ownTart } from '../../__setup__/life.ts';

// value: an engine of the proof over a `tart` that holds the image `base`, with the machine `dev` made from it and
// started; the file of every run of `tart`, whether the engine answered, and what ends it. With programs given, a guest has no other.
export async function machine(programs: Readonly<Record<string, string>> = {}) {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const folder = join(place.machines, 'programs');
    for (const [name, text] of Object.entries(programs)) {
        mkdirSync(folder, { mode: 0o700, recursive: true });
        writeFileSync(join(folder, name), text, { mode: 0o700 });
    }
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    const ready = await soon(async () => await answers(place.socket));
    await call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
    await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
    const left = async () => {
        await engine.stdin.end();
        return await endedWithin(engine);
    };
    return { left, place, ready, runs };
}
