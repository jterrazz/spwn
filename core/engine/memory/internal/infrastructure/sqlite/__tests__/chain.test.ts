import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { newer } from '../../../../contract/memory.ts';
import type { Place, Rows, Step } from '../../../../contract/memory.ts';
import { before, file, open } from '../sqlite.ts';
import { held } from './__setup__/held.ts';

const context = background();
const encoder = new TextEncoder();

// value: each file's sha256 and the time its bytes last changed.
function stamped(dir: string, names: readonly string[]): readonly string[] {
    return names.map((name) => {
        const path = join(dir, name);
        const sum = createHash('sha256').update(readFileSync(path)).digest('hex');
        return `${name} ${sum} ${String(statSync(path).mtimeMs)}`;
    });
}

describe('chain', () => {
    test('a memory of a newer shape whose log holds writes is refused with its file and its log as they were', async () => {
        // Given - a memory a build of one step keeps open, its last writes in its log, copied as it stands
        const written = held();
        const shelf = await open(written.place, [
            { change: () => undefined, number: 1, says: 'a step of a newer build', shapes: {} },
        ]);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('in the log'));
        const { dir, place } = held();
        for (const name of [file, `${file}-wal`]) {
            copyFileSync(join(written.dir, name), join(dir, name));
            chmodSync(join(dir, name), 0o600);
        }
        await shelf.close();
        const kept = stamped(dir, [file, `${file}-wal`]);

        // When - a build of no step opens the copy
        let refused: unknown;
        try {
            await open(place, []);
        } catch (error) {
            refused = error;
        }

        // Then - it is refused as newer, and neither the file nor its log was written
        expect(failure(refused)?.mode.code).toBe(newer.code);
        expect(stamped(dir, [file, `${file}-wal`])).toStrictEqual(kept);
    });

    test('two openers of one memory run its chain once', async () => {
        // Given - a memory of shape 0, a counting step, and a second opener held at the copy until the first is done
        const { place } = held();
        const first = await open(place, []);
        await first.put(context, 'probe.one', 'a', encoder.encode('a'));
        await first.close();
        let runs = 0;
        const chain: readonly Step[] = [
            {
                change: (rows: Rows) => {
                    runs += 1;
                    rows.put('probe.one', 'b', encoder.encode(String(runs)));
                },
                number: 1,
                says: 'counts its runs',
                shapes: {},
            },
        ];
        const { promise: done, resolve: release } = Promise.withResolvers<undefined>();
        const waiting: Place = {
            ...place,
            at: async (name) => {
                if (name === before(0)) {
                    await done;
                }
                return await place.at(name);
            },
        };

        // When - the second opener starts, the first opens and closes, then the second goes on
        const second = open(waiting, chain);
        const opened = await open(place, chain);
        await opened.close();
        release(undefined);
        const later = await second;
        const [counted] = await later.get(context, 'probe.one', 'b');
        await later.close();

        // Then - the step ran once, and the row it wrote is the first run's
        expect([runs, new TextDecoder().decode(counted)]).toStrictEqual([1, '1']);
    });
});
