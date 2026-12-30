import { existsSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Installed, Installs } from '../../../../../engine/system/contract/local.ts';
import { leaf } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import { fetching, listed, unpacking } from '../../../__tests__/environment/release.adapter.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import type { Program } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import {
    hex,
    hosting,
    macho,
    ownTart,
    program,
    sealed,
} from '../../../__tests__/hypervisor/told.ts';
import { tart } from '../../../composition.ts';
import { tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { owned } from '../../../internal/infrastructure/tart/owned.ts';
import { install } from '../../../internal/infrastructure/tart/place.ts';

const context = background();

// value: the bytes of an archive of a release, as a proof hands them.
const archive = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80]);

const https = 'https://example.test/tart.tar.gz';

// value: a `curl` or a `tar` that tells the proof the folder it works in, then does what it does: write the archive it
// is handed, list one program, or unpack the program it is handed.
function watching(body: string | Uint8Array, look: (inside: string) => void): Program {
    return {
        answers: async (command) => {
            const args = command.args ?? [];
            const out = args.indexOf('--output');
            if (out !== -1) {
                look(dirname(args[out + 1] ?? ''));
                writeFileSync(args[out + 1] ?? '', body);
                return { errors: '', exit: 0, output: '' };
            }
            const into = args.indexOf('-C');
            const listing = args.indexOf('-tzvf');
            look(into === -1 ? dirname(args[listing + 1] ?? '') : (args[into + 1] ?? ''));
            if (args.includes('-tzvf')) {
                return { errors: '', exit: 0, output: listed };
            }
            const unpacked = await unpacking(String(body)).answers?.(command, context);
            return unpacked ?? { errors: '', exit: 0, output: '' };
        },
    };
}

// value: the door of installs that reads the program a disk holds as the engine's own `tart`, as the shipped engine
// reads one: there when the disk holds it, at the place it is asked.
class OnDisk implements Installs {
    readonly #disk: Disk;

    constructor(folder: Disk) {
        this.#disk = folder;
    }

    async installed(_context: Context, path: string): Promise<Installed | undefined> {
        return await Promise.resolve(
            this.#disk.there(program) ? { ...ownTart(), path } : undefined,
        );
    }
}

// value: whether a folder `tart` stands beside the folder a command works in.
function landed(inside: string): boolean {
    return existsSync(join(dirname(inside), 'tart'));
}

describe('landing', () => {
    test('the folder a release is placed in is closed to everyone but the engine from the first byte fetched into it', async () => {
        // Given - a `curl` and a `tar` that each read the mode of the folder they write into, when they are run
        const modes: number[] = [];
        const runner = new Runner({
            '/usr/bin/curl': watching(archive, (inside) => {
                modes.push(statSync(inside).mode % 0o1000);
            }),
            '/usr/bin/tar': watching('a program\n', (inside) => {
                modes.push(statSync(inside).mode % 0o1000);
            }),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { url: https, digest: hex(archive) },
        );

        // Then - the folder was at 0700 when the fetch wrote into it, when the listing read it and when the unpack did
        expect(modes).toStrictEqual([0o700, 0o700, 0o700]);
    });

    test('the folder tart lands only once everything is placed, and holds the program as placed', async () => {
        // Given - a `curl` and a `tar` that each say whether a folder `tart` stands when they are run
        const seen: boolean[] = [];
        const runner = new Runner({
            '/usr/bin/curl': watching(archive, (inside) => {
                seen.push(landed(inside));
            }),
            '/usr/bin/tar': watching('a program\n', (inside) => {
                seen.push(landed(inside));
            }),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { url: https, digest: hex(archive) },
        );

        // Then - none stood while the release was fetched, listed and unpacked, and it stands whole after
        expect([
            seen,
            folder.names(),
            new TextDecoder().decode(folder.holds(program).bytes),
        ]).toStrictEqual([[false, false, false], ['tart'], 'a program\n']);
    });

    test.each([
        [
            'an archive of too many entries',
            Array.from({ length: 513 }, () => listed).join(''),
            'entries',
        ],
        [
            'an entry of more than 128 MiB',
            '-rw-r--r--  0 501 20 134217729 Jan  1 00:00 big\n',
            'entry',
        ],
        [
            'an archive of more than 256 MiB in all',
            Array.from(
                { length: 3 },
                () => '-rw-r--r-- 501/20 100000000 2026-01-01 00:00 part\n',
            ).join(''),
            'all',
        ],
        ['a line whose size is not read', 'tart.app/Contents/MacOS/tart\n', 'unread'],
    ] as const)(
        'an archive past the bounds of its listing is refused before anything is unpacked: %s',
        async (_, listing) => {
            // Given - a release whose archive is pinned, and a `tar` whose listing the case says
            const runner = new Runner({
                '/usr/bin/curl': fetching(archive),
                '/usr/bin/tar': unpacking('a program\n', listing),
            });
            const folder = await disk();

            // When - the engine's own `tart` is installed
            const installed = await code(
                install(
                    context,
                    { data: folder.root, files: folder.files, runner },
                    { url: https, digest: hex(archive) },
                ),
            );

            // Then - it is unplaced, no unpack ran, and nothing stays
            expect([
                installed,
                runner.asked().map((asked) => asked.args?.[0]),
                folder.names(),
            ]).toStrictEqual([unplaced.code, ['--disable', '--numeric-owner'], []]);
        },
    );

    test('an archive of 512 entries, none of 128 MiB and 256 MiB in all, is unpacked', async () => {
        // Given - a listing exactly at each bound: 512 entries, one of 128 MiB, 256 MiB in all
        const listing = `-rw-r--r--  0 501 20 134217728 Jan  1 00:00 a\n-rw-r--r-- 501/20 134217728 2026-01-01 00:00 b\n${Array.from({ length: 510 }, () => 'drwxr-xr-x  0 501 20 0 Jan  1  2025 d/\n').join('')}`;
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n', listing),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        const installed = await code(
            install(
                context,
                { data: folder.root, files: folder.files, runner },
                { url: https, digest: hex(archive) },
            ),
        );

        // Then - it is placed
        expect([installed, folder.names()]).toStrictEqual(['', ['tart']]);
    });

    test('an engine killed while it places leaves no tart, and the next open sweeps what it left and places cleanly', async () => {
        // Given - the leavings of a kill in the middle of a fetch, of an unpack and of a landing, in the engine's folder
        const folder = await disk(leaf);
        folder.lay('tart.placing-killed-fetch/tart.tar.gz', archive.slice(0, 3), 0o644);
        folder.lay('tart.placing-killed-unpack/tart.tar.gz', archive, 0o644);
        folder.lay('tart.placing-killed-unpack/tart.app/Contents/MacOS/tart', 'half', 0o755);
        folder.lay('.tart.spwn-killed-landing/tart.app/Contents/MacOS/tart', 'half', 0o755);
        for (const left of [
            'tart.placing-killed-fetch',
            'tart.placing-killed-unpack',
            '.tart.spwn-killed-landing',
        ]) {
            folder.closed(left);
        }
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const installs = new OnDisk(folder);

        // When - the engine's own `tart` is opened, from the release the proof pins
        const opened = await code(
            owned(
                context,
                { data: folder.root, files: folder.files, hosting, installs, runner },
                { url: https, digest: hex(archive) },
            ),
        );

        // Then - it opened, nothing of the kill is left, and the release is placed whole
        expect([
            opened,
            folder.names(),
            new TextDecoder().decode(folder.holds(program).bytes),
        ]).toStrictEqual(['', ['tart'], 'a program\n']);
    });

    test('an open of an engine whose tart is untrusted fails as it is, and places nothing', async () => {
        // Given - a `tart` placed whose program is not the one its recorded sum holds
        const folder = await disk(leaf);
        sealed(folder);
        folder.lay(program, new Uint8Array([...macho, 0x01]), 0o755);
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });

        // When - the engine's own `tart` is opened
        const opened = await code(
            tart(context, {
                data: folder.root,
                files: folder.files,
                hosting,
                installs: new OnDisk(folder),
                runner,
            }),
        );

        // Then - the failure is the one the sum raised, no fetch ran, and the folder is as it was
        expect([opened, runner.asked(), folder.names()]).toStrictEqual([
            tartUntrusted.code,
            [],
            ['tart'],
        ]);
    });

    // invariant: `tart` runs on macOS alone, so an engine on any other system places none: its `tart` missing stays
    // missing, and no release is fetched (the engine runs its own tart by default).
    test('an open off a Mac where no tart stands places none, and says it missing', missingTart);
});

async function missingTart(): Promise<void> {
    // Given - a host outside macOS with no installed guest manager
    const folder = await disk(leaf);
    const runner = new Runner({
        '/usr/bin/curl': fetching(archive),
        '/usr/bin/tar': unpacking('a program\n'),
    });

    // When - try to open the hypervisor
    const opened = await code(
        owned(
            context,
            {
                data: folder.root,
                files: folder.files,
                hosting: { ...hosting, on: 'linux' },
                installs: new OnDisk(folder),
                runner,
            },
            { url: https, digest: hex(archive) },
        ),
    );

    // Then - opening reports the missing manager and creates no files
    expect([opened, folder.names()]).toStrictEqual(['hypervisor.tart-missing', []]);
}
