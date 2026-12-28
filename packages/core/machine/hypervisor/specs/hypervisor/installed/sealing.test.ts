import { linkSync, renameSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { leaf } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { disk, realInstalls } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { hosting, macho, program, sealed, sumName } from '../../../__tests__/hypervisor/told.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';

const context = background();
const minute = 60_000;
const day = 24 * 60 * minute;

// value: the bytes of the program, and the time it says they were written, in seconds.
const bytes = new Uint8Array([...macho, 1, 2]);
const written = 1_700_000_000;

// value: the engine's own `tart` on a real disk, read by the real doors, with the sums of its program counted, a clock
// that stands an hour after the program was laid, and one list asked of it.
async function opened(late = 60 * minute) {
    const folder: Disk = sealed(await disk(leaf), bytes);
    const at = join(folder.root, program);
    utimesSync(at, written, written);
    const clock = { now: Date.now() + late, sums: 0 };
    const files = new Proxy(folder.files, {
        get: (target, key): unknown =>
            key === 'digest'
                ? async (asked: Context, name: string, most: number) => {
                      clock.sums += 1;
                      return await target.digest(asked, name, most);
                  }
                : key === 'read'
                  ? target.read.bind(target)
                  : Reflect.get(target, key, target),
    });
    const runner = new Runner({ [at]: { says: '[]' } });
    const tart = await own(context, {
        data: folder.root,
        files,
        hosting: { ...hosting, now: () => clock.now },
        installs: realInstalls(),
        runner,
    });
    const list = async (): Promise<string> => await code(tart.guests(context));
    return { at, clock, folder, list, runner };
}

// value: the program written in place with other bytes of the same length, and its time of writing put back.
function forged(at: string): void {
    writeFileSync(at, new Uint8Array([...macho, 9, 9]), { flag: 'r+' });
    utimesSync(at, written, written);
}

describe('sealing', () => {
    test('fifty runs in a minute take the one sum of the start', async () => {
        // Given - the engine's own `tart`, opened, then fifty lists over a minute
        const { clock, list, runner } = await opened();
        const said = new Set<string>();
        for (let run = 0; run < 50; run += 1) {
            clock.now += minute / 50;
            said.add(await list());
        }

        // Then - every one ran, and the program was summed once
        expect([[...said], runner.asked().length, clock.sums]).toStrictEqual([[''], 50, 1]);
    });

    test('a program written in place, of the same length and with its time put back, is summed again and never run', async () => {
        // Given - a list that ran, then other bytes in the same file, which says the same length and time of writing
        const { at, clock, list, runner } = await opened();
        const before = await list();
        const was = statSync(at);
        forged(at);
        const now = statSync(at);

        // Then - the next list is refused after a second sum, and so is the one after
        expect([now.size, now.ino, now.mtimeMs]).toStrictEqual([was.size, was.ino, was.mtimeMs]);
        expect([before, await list(), await list()]).toStrictEqual([
            '',
            tartUntrusted.code,
            tartUntrusted.code,
        ]);
        expect([runner.asked().length, clock.sums]).toStrictEqual([1, 3]);
    });

    test('a program touched, its bytes the same, is summed once more and runs', async () => {
        // Given - a list, the program's times set, then two lists
        const { at, clock, list } = await opened();
        await list();
        utimesSync(at, 1, 1);

        // Then - both ran, for one sum more
        expect([await list(), await list(), clock.sums]).toStrictEqual(['', '', 2]);
    });

    test('a second name, another file of the same bytes, and a changed record are each refused', async () => {
        // Given - three copies that ran once, each then changed in its own way
        const named = await opened();
        const replaced = await opened();
        const unrecorded = await opened();
        for (const one of [named, replaced, unrecorded]) {
            await one.list();
        }
        linkSync(named.at, join(named.folder.root, 'other'));
        replaced.folder.lay('other', bytes, 0o755);
        renameSync(join(replaced.folder.root, 'other'), replaced.at);
        unrecorded.folder.lay(sumName, 'another', 0o600);

        // Then - none runs again
        expect([await named.list(), await replaced.list(), await unrecorded.list()]).toStrictEqual([
            tartUntrusted.code,
            tartUntrusted.code,
            tartUntrusted.code,
        ]);
        expect(unrecorded.clock.sums).toBe(1);
    });

    test('a sum is held for a day at most, and never past a clock set back', async () => {
        // Given - lists right before a day has gone, at a day, then with the clock set back an hour
        const { clock, list } = await opened(2 * 60 * minute);
        const sums: number[] = [];
        for (const step of [day - 1, 1, -60 * minute, 0]) {
            clock.now += step;
            await list();
            sums.push(clock.sums);
        }

        // Then - one sum more at the day, one at the clock set back, none after
        expect(sums).toStrictEqual([1, 2, 3, 3]);
    });

    test('a program that changed a moment ago is summed at each run until two seconds have gone', async () => {
        // Given - a program laid now, and lists at once, then after three seconds
        const { clock, list } = await opened(0);
        await list();
        const young = clock.sums;
        clock.now += 3000;
        await list();
        await list();

        // Then - the first run took a sum of its own, and the two later ones share one
        expect([young, clock.sums]).toStrictEqual([2, 3]);
    });
});
