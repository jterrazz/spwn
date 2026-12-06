import { closeSync, openSync, renameSync, writeSync } from 'node:fs';
import { join } from 'node:path';

import { keptAfter } from '../../../../../engine/system/contract/files.ts';
import type { Read } from '../../../../../engine/system/contract/files.ts';
import type { Installed } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tart as composed } from '../../../composition.ts';
import { tartMissing, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { find, place } from '../../../internal/infrastructure/tart/installed.ts';
import { createTart, own } from '../../../internal/infrastructure/tart/own.ts';
import { code } from '../../__setup__/contract.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { disk, realInstalls } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, configured, data } from '../__setup__/places.ts';
import {
    argsOf,
    elf,
    hosting,
    listing,
    macho,
    none,
    ownTart,
    program,
    script,
    sealed,
} from '../__setup__/told.ts';

const context = background();

function owned(): HeldInstalls {
    return new HeldInstalls({ [binary]: ownTart() });
}

function changed(change: (installed: Installed) => Installed): HeldInstalls {
    return new HeldInstalls({ [binary]: change(ownTart()) });
}

// value: each command's program, and whether a folder of an account's programs was handed to it.
function handed(runner: Runner): readonly (readonly [string, boolean])[] {
    return runner.asked().map((command) => {
        const env = (command.env ?? []).join(' ');
        return [command.program, env.includes('/.local/bin')] as const;
    });
}

// value: the path a find answers, or the code of its refusal.
async function foundAt(act: Promise<Installed>): Promise<string> {
    try {
        const found = await act;
        return found.path;
    } catch (error) {
        return await code(Promise.reject(thrown(error)));
    }
}

// value: a `tart` asked by its bare name, as a PATH would find it.
async function byName(runner: Runner): Promise<unknown> {
    await Promise.resolve();
    return createTart(runner, data, 'tart', hosting);
}

function thrown(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

describe('installed', () => {
    test('testTartIsNeverLookedForOnAPath', async () => {
        // Given - a `tart` on the PATH, one of Homebrew, and the engine's own, each answering a list
        const shim = '/proof/someone/.local/bin/tart';
        const homebrew = '/opt/homebrew/bin/tart';
        const programs = {
            [binary]: { says: '[]' },
            [homebrew]: { says: '[]' },
            [shim]: { says: '[]' },
        };
        const lone = new Runner(programs);
        const files = await disk();
        const onlyHomebrew = new HeldInstalls({ [homebrew]: { ...ownTart(), path: homebrew } });

        // When - the hypervisor is composed where only Homebrew's is installed, then where the engine's own is
        const homebrewed = await code(
            composed(context, {
                data,
                files: files.files,
                hosting,
                installs: onlyHomebrew,
                runner: lone,
            }),
        );
        const runner = new Runner(programs);
        const technology = await composed(context, {
            data,
            files: sealed(await disk()).files,
            hosting,
            installs: owned(),
            runner,
        });
        await technology.guests(context);
        const bare = await code(byName(runner));

        // Then - with none of its own only the fetch of its release runs; with its own, every run is of it alone
        expect([
            homebrewed,
            lone.asked().map((command) => command.program),
            handed(runner),
            bare,
        ]).toStrictEqual([unplaced.code, ['/usr/bin/curl'], [[binary, false]], tartUntrusted.code]);
    });

    test.each([
        ['{"os":"darwin"}', 'macos'],
        ['{"os":"linux"}', 'linux'],
        ['{"os":"windows"}', ''],
        ['', ''],
    ] as const)('testAGuestMadeIsOfTheSystemTartWroteForIt: %p', async (written, want) => {
        // Given - a `tart` that lists none, and the configuration it wrote for dev, or none
        const empty = await disk();
        const folder = empty.folder('vms/vms/dev');
        if (written !== '') {
            folder.lay(configured('dev'), written, 0o644);
        }
        const runner = new Runner({ [binary]: { answers: none } });
        const technology = createTart(runner, data, binary, hosting).reads(folder.files);

        // When - dev is made from base
        const made = await technology.create(context, 'dev', 'base').then(
            (one) => one.system,
            () => '',
        );

        // Then - it is of the system written; one not read is a failure, and the guest is deleted
        expect([made, argsOf(runner)]).toStrictEqual([
            want,
            [
                listing,
                ['clone', 'base', 'dev'],
                ['set', 'dev', '--random-mac'],
                ...(want === '' ? [['delete', 'dev']] : []),
            ],
        ]);
    });

    test.each([
        ["a Mach-O program of the engine's account", 'darwin', (i: Installed) => i, binary],
        [
            'a universal program',
            'darwin',
            (i: Installed) => ({ ...i, head: new Uint8Array([0xca, 0xfe, 0xba, 0xbe]) }),
            binary,
        ],
        ['an ELF program on Linux', 'linux', (i: Installed) => ({ ...i, head: elf }), binary],
        [
            'one of root',
            'darwin',
            (i: Installed) => ({ ...i, owner: 'root' as const }),
            tartUntrusted.code,
        ],
        [
            'a link to a program elsewhere',
            'darwin',
            (i: Installed) => ({ ...i, path: '/opt/homebrew/Cellar/tart/2.30.0/bin/tart' }),
            tartUntrusted.code,
        ],
        [
            'a script at the place',
            'darwin',
            (i: Installed) => ({ ...i, head: script }),
            tartUntrusted.code,
        ],
        [
            'a script whose first line is short',
            'darwin',
            (i: Installed) => ({ ...i, head: new TextEncoder().encode('#!') }),
            tartUntrusted.code,
        ],
        [
            'a program of another system',
            'darwin',
            (i: Installed) => ({ ...i, head: elf }),
            tartUntrusted.code,
        ],
        ['a Mach-O on Linux', 'linux', (i: Installed) => i, tartUntrusted.code],
        [
            'an empty file',
            'darwin',
            (i: Installed) => ({ ...i, head: new Uint8Array() }),
            tartUntrusted.code,
        ],
        [
            'one its group can write',
            'darwin',
            (i: Installed) => ({ ...i, permissions: 0o775 }),
            tartUntrusted.code,
        ],
        [
            'one anyone can write',
            'darwin',
            (i: Installed) => ({ ...i, permissions: 0o757 }),
            tartUntrusted.code,
        ],
        [
            'one of another account',
            'darwin',
            (i: Installed) => ({ ...i, owner: 'other' as const }),
            tartUntrusted.code,
        ],
        [
            'one no one can run',
            'darwin',
            (i: Installed) => ({ ...i, permissions: 0o644 }),
            tartUntrusted.code,
        ],
        [
            'one in a folder of root',
            'darwin',
            (i: Installed) => ({ ...i, folderOwner: 'root' as const }),
            tartUntrusted.code,
        ],
        [
            'one in a folder of another account',
            'darwin',
            (i: Installed) => ({ ...i, folderOwner: 'other' as const }),
            tartUntrusted.code,
        ],
        [
            'one in a folder its group can write',
            'darwin',
            (i: Installed) => ({ ...i, folderPermissions: 0o775 }),
            tartUntrusted.code,
        ],
        [
            'one in a folder anyone can write',
            'darwin',
            (i: Installed) => ({ ...i, folderPermissions: 0o757 }),
            tartUntrusted.code,
        ],
    ] as const)(
        'testOnlyAProgramOfTheSystemThatOnlyTheEnginesAccountCanChangeIsTart: %s',
        async (_, on, change, want) => {
            // Given - the engine's own `tart` as the door reads it, changed as the case says
            const installs = changed(change);

            // When - it is found at its place
            const found = await foundAt(find(context, installs, on, binary));

            // Then - it is taken only when it is a program of the system only the engine's account can change
            expect([place(data), found]).toStrictEqual([binary, want]);
        },
    );

    test('testOnlyAProgramOfTheSystemThatOnlyTheEnginesAccountCanChangeIsTart: nothing installed', async () => {
        // Given - a computer with no `tart` at the place

        // When - it is found
        const found = await code(find(context, new HeldInstalls(), 'darwin', binary));

        // Then - it is missing
        expect(found).toBe(tartMissing.code);
    });

    test.each([
        [
            'the file replaced',
            (i: HeldInstalls) => i.held.set(binary, { ...ownTart(), file: { dev: 1n, ino: 43n } }),
            tartUntrusted.code,
        ],
        [
            'the file on another device',
            (i: HeldInstalls) => i.held.set(binary, { ...ownTart(), file: { dev: 2n, ino: 42n } }),
            tartUntrusted.code,
        ],
        [
            'its folder replaced',
            (i: HeldInstalls) =>
                i.held.set(binary, { ...ownTart(), folder: { dev: 1n, ino: 40n } }),
            tartUntrusted.code,
        ],
        [
            'the file made writable by its group',
            (i: HeldInstalls) => i.held.set(binary, { ...ownTart(), permissions: 0o775 }),
            tartUntrusted.code,
        ],
        [
            'its folder made writable by its group',
            (i: HeldInstalls) => i.held.set(binary, { ...ownTart(), folderPermissions: 0o775 }),
            tartUntrusted.code,
        ],
        ['the file taken away', (i: HeldInstalls) => i.held.delete(binary), tartMissing.code],
        ['its bytes changed in place', 'bytes', tartUntrusted.code],
    ] as const)('testEveryRunOfTheEnginesOwnTartIsOfTheFileItRead: %s', async (_, change, want) => {
        // Given - the engine's own `tart`, sealed, composed and run once
        const installs = owned();
        const folder = sealed(await disk());
        const runner = new Runner({ [binary]: { says: '[]' } });
        const technology = await own(context, {
            data,
            files: folder.files,
            hosting,
            installs,
            runner,
        });
        await technology.guests(context);

        // When - the file is changed as the case says, then a list and a stop are asked
        if (change === 'bytes') {
            folder.lay(program, new Uint8Array([...macho, 0x01]), 0o755);
        } else {
            change(installs);
        }
        const listed = await code(technology.guests(context));
        const stopped = await code(technology.stop(context, 'dev'));

        // Then - each is refused before it runs: only the run before the change was made
        expect([listed, stopped, runner.asked().length]).toStrictEqual([want, want, 1]);
    });

    // invariant: the bytes of the engine's own `tart` are never read whole before a run: the sum held to the record is
    // the one the door says it sees of the program, which it takes chunk by chunk and keeps while the file is
    // unchanged, so no run holds the whole program in one buffer, nor the engine's one thread while it is read.
    test('the sum held to the record before a run is the one the door sees, the program never read whole', async () => {
        // Given - the engine's own `tart`, sealed, behind a door that refuses to read the program's bytes
        const folder = sealed(await disk());
        const door = folder.files;
        const files = new Proxy(door, {
            get: (target, key): unknown =>
                key === 'read'
                    ? async (asked: Context, name: string, most: number): Promise<Read> => {
                          if (name === program) {
                              return await Promise.reject(new Error('the program was read whole'));
                          }
                          return await target.read(asked, name, most);
                      }
                    : Reflect.get(target, key, target),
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
        'the engine\'s own `tart` %s after its sum was kept is never run',
        async (_, change) => {
            // Given - the engine's own `tart`, sealed, and another of its length beside it, both unchanged past the
            // Given - while a sum waits for before the door keeps it, then composed and run once
            const bytes = new Uint8Array([...macho, 0x01]);
            const folder = sealed(await disk(), bytes).lay(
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

    test('a place that is a link to a file anyone of the account can write, read by the real door, is never trusted', async () => {
        // Given - a program of this system the account owns elsewhere, and the place of `tart` a link to it
        const folder = await disk();
        folder.lay('elsewhere/tart', new Uint8Array([...macho, ...elf]), 0o755);
        folder.link('data/tart', `${folder.root}/elsewhere/tart`);

        // When - the real door reads the place
        const found = await code(
            find(context, realInstalls(), 'darwin', `${folder.root}/data/tart`),
        );

        // Then - the place is a link, so it is untrusted
        expect(found).toBe(tartUntrusted.code);
    });

    test('a place under a folder that is a link, read by the real door, is never trusted', async () => {
        // Given - the engine's own `tart` in a real folder, reached through a folder that is a link to it
        const folder = await disk();
        folder.lay('real/tart.app/Contents/MacOS/tart', macho, 0o755);
        folder.link('linked', `${folder.root}/real`);

        // When - the real door reads it by its path through the link, then by its own
        const through = await code(
            find(
                context,
                realInstalls(),
                'darwin',
                `${folder.root}/linked/tart.app/Contents/MacOS/tart`,
            ),
        );
        const direct = await code(
            find(
                context,
                realInstalls(),
                'darwin',
                `${folder.root}/real/tart.app/Contents/MacOS/tart`,
            ),
        );

        // Then - through the link it is untrusted, by its own path it is taken
        expect([through, direct]).toStrictEqual([tartUntrusted.code, '']);
    });
});
