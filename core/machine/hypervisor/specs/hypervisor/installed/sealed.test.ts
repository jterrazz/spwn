import { closeSync, openSync, renameSync, writeSync } from 'node:fs';
import { join } from 'node:path';

import { keptAfter } from '../../../../../engine/system/contract/files.ts';
import type { Read } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';
import { code } from '../../__setup__/contract.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hosting, macho, ownTart, program, sealed } from '../__setup__/told.ts';

const context = background();

function owned(): HeldInstalls {
    return new HeldInstalls({ [binary]: ownTart() });
}

describe('sealed', () => {
    // invariant: the bytes of the engine's own `tart` are never read whole before a run: the sum held to the record is
    // the one the door says it sees of the program, which it takes chunk by chunk and keeps while the file is
    // unchanged, so no run holds the whole program in one buffer, nor the engine's one thread while it is read.
    test('the sum held to the record before a run is the one the door sees, the program never read whole', async () => {
        // Given - the engine's own `tart`, sealed, behind a door that refuses to read the program's bytes
        const door = sealed(await disk()).files;
        const files = new Proxy(door, {
            get: (target, key): unknown => {
                if (key === 'read') {
                    return async (asked: Context, name: string, most: number): Promise<Read> => {
                        if (name === program) {
                            return await Promise.reject(new Error('the program was read whole'));
                        }
                        return await target.read(asked, name, most);
                    };
                }
                const found: unknown = Reflect.get(target, key, target);
                return typeof found === 'function' ? found.bind(target) : found;
            },
        });
        const runner = new Runner({ [binary]: { says: '[]' } });

        // When - the hypervisor is composed and its guests are listed
        const technology = await own(context, { data, files, hosting, installs: owned(), runner });
        const listed = await code(technology.guests(context));

        // Then - the sum the door sees is the recorded one, so the list ran
        expect([listed, runner.asked().length]).toStrictEqual(['', 1]);
    });

    test.each([
        [
            'changed in place to the same length',
            (folder: Disk): void => {
                const fd = openSync(join(folder.root, program), 'r+');
                writeSync(fd, new Uint8Array([0x02]), 0, 1, macho.length);
                closeSync(fd);
            },
        ],
        [
            'swapped for another of the same length',
            (folder: Disk): void => {
                renameSync(join(folder.root, 'other'), join(folder.root, program));
            },
        ],
    ] as const)(
        "the engine's own `tart` %s after its sum was kept is never run",
        async (_, change) => {
            // Given - the engine's own `tart`, sealed, and another of its length beside it, both unchanged past the
            // Given - while a sum waits for before the door keeps it, then composed and run once
            const folder = sealed(await disk(), new Uint8Array([...macho, 0x01])).lay(
                'other',
                new Uint8Array([...macho, 0x03]),
                0o755,
            );
            await Bun.sleep(keptAfter + 250);
            const runner = new Runner({ [binary]: { says: '[]' } });
            const technology = await own(context, {
                data,
                files: folder.files,
                hosting,
                installs: owned(),
                runner,
            });
            const first = await code(technology.guests(context));

            // When - the program is changed as the case says, then a list is asked
            change(folder);
            const listed = await code(technology.guests(context));

            // Then - the run before the change was made, and the list after it is refused before it runs
            expect([first, listed, runner.asked().length]).toStrictEqual([
                '',
                tartUntrusted.code,
                1,
            ]);
        },
    );
});
