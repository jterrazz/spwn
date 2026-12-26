import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon } from '../../__setup__/homes.ts';
import { call, guests, ownTart } from '../../__setup__/life.ts';

// value: an engine of the proof over a `tart` that holds the image `base`, with the machine `dev` made from it and
// started; the file of every run of `tart`, whether the engine answered, and what ends it. With programs given, a guest
// has no other but the `sudo` every guest has, by which a start on a Mac places the device's key: without it that start
// stops the machine again.
export async function machine(programs: Readonly<Record<string, string>> = {}) {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const folder = join(place.machines, 'programs');
    const given: Readonly<Record<string, string>> =
        Object.keys(programs).length === 0 ? {} : { sudo: 'exit 0\n', ...programs };
    for (const [name, text] of Object.entries(given)) {
        mkdirSync(folder, { mode: 0o700, recursive: true });
        writeFileSync(join(folder, name), text, { mode: 0o700 });
    }
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    const ready = await soon(async () => await answers(place.socket));
    for (const act of [
        '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
        '{"call":"machines.start","input":{"name":"dev"}}',
    ]) {
        const said = await call(place, act);
        if (!said.startsWith('{"answer"')) {
            throw new Error(`the machine of the proof is not running: ${said}`);
        }
    }
    const left = async () => {
        await engine.stdin.end();
        return await endedWithin(engine);
    };
    return { left, place, ready, runs };
}
