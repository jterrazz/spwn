import { existsSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Installed, Installs } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { leaf } from '../../../../../kernel/configuration/place.ts';
import { tart } from '../../../composition.ts';
import { tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { summed } from '../../../internal/infrastructure/tart/installed.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';
import { install, pinned } from '../../../internal/infrastructure/tart/place.ts';
import { code } from '../../__setup__/contract.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { fetching, listed, unpacking } from '../../__setup__/release.adapter.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import type { Program } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hex, hosting, macho, ownTart, program, sealed, sumName } from '../__setup__/told.ts';

const context = background();

// value: the bytes of an archive of a release, as a proof pins them.
const archive = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80]);

const https = 'https://example.test/tart.tar.gz';

// value: the words `curl` is handed to fetch the release, the folder it is placed in written as `<data>/<staging>`.
const curlArgs = [
    '--disable',
    '--fail',
    '--silent',
    '--show-error',
    '--location',
    '--proto',
    '=https',
    '--proto-redir',
    '=https',
    '--max-filesize',
    '33554432',
    '--output',
    '<data>/<staging>/tart.tar.gz',
    https,
];

// value: words of a command with the folder of data and the random folder a release is placed in written as the case
// names them.
function normalised(folder: Disk, args: readonly string[] | undefined): readonly string[] {
    return (args ?? []).map((word) =>
        word.replace(folder.root, '<data>').replace(/tart\.placing-[0-9a-f-]{36}/u, '<staging>'),
    );
}

// value: a `curl` or a `tar` that tells the proof the folder it works in, then does what it does: write the archive it
// is handed, list one program, or unpack the program it is handed.
function watching(body: Uint8Array | string, look: (inside: string) => void): Program {
    return {
        answers: (command) => {
            const args = command.args ?? [];
            const out = args.indexOf('--output');
            if (out >= 0) {
                look(dirname(args[out + 1] ?? ''));
                writeFileSync(args[out + 1] ?? '', body);
                return { errors: '', exit: 0, output: '' };
            }
            const into = args.indexOf('-C');
            look(into >= 0 ? (args[into + 1] ?? '') : dirname(args[1] ?? ''));
            if (args.includes('-tzvf')) {
                return { errors: '', exit: 0, output: listed };
            }
            return (
                unpacking(String(body)).answers?.(command) ?? { errors: '', exit: 0, output: '' }
            );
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

function bit(mode: number, value: number): boolean {
    return Math.trunc(mode / value) % 2 === 1;
}

describe('place', () => {
    test.each([
        ['the pinned bytes', archive, 'a program\n', ''],
        ['bytes of another sum', new Uint8Array([...archive, 0x0a]), 'a program\n', unplaced.code],
        ['a fetch that fails', undefined, 'a program\n', unplaced.code],
        ['an unpack that fails', archive, undefined, unplaced.code],
    ] as const)(
        'testTheEnginesOwnTartIsPlacedFromItsPinnedReleaseAlone: %s',
        async (_, fetched, unpacked, want) => {
            // Given - a release pinned to the sum of an archive, a `curl` that fetches what the case says, and a `tar`
            const release = { sum: summed(archive), url: https };
            const runner = new Runner({
                '/usr/bin/curl': fetching(fetched),
                '/usr/bin/tar': unpacking(unpacked),
            });
            const folder = await disk();

            // When - the engine's own `tart` is installed from it
            const installed = await code(
                install(context, { data: folder.root, files: folder.files, runner }, release),
            );
            const placed = folder.holds(program);

            // Then - placed from the pinned bytes alone, fetched to a file over https and unpacked from it; else no folder
            expect([
                pinned.sum,
                pinned.url.endsWith('/2.42.0/tart.tar.gz'),
                installed,
                placed.there,
                placed.there && bit(placed.mode, 0o100),
                folder.names(),
                runner
                    .asked()
                    .map((asked) => [asked.program, asked.env, normalised(folder, asked.args)]),
            ]).toStrictEqual([
                'a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf',
                true,
                want,
                want === '',
                want === '',
                want === '' ? ['tart'] : [],
                [
                    ['/usr/bin/curl', ['PATH=/usr/bin:/bin:/usr/sbin:/sbin'], curlArgs],
                    ...(fetched?.length === archive.length
                        ? [
                              [
                                  '/usr/bin/tar',
                                  ['PATH=/usr/bin:/bin:/usr/sbin:/sbin'],
                                  ['-tzvf', '<data>/<staging>/tart.tar.gz'],
                              ],
                              [
                                  '/usr/bin/tar',
                                  ['PATH=/usr/bin:/bin:/usr/sbin:/sbin'],
                                  [
                                      '-xzf',
                                      '<data>/<staging>/tart.tar.gz',
                                      '-C',
                                      '<data>/<staging>',
                                  ],
                              ],
                          ]
                        : []),
                ],
            ]);
        },
    );

    test('the engine reads no configuration file of curl: --disable is its first argument', async () => {
        // Given - a release whose archive a `curl` fetches and a `tar` unpacks
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { sum: summed(archive), url: https },
        );

        // Then - the first word handed to curl is the one that makes it skip ~/.curlrc
        expect(runner.asked()[0]?.args?.[0]).toBe('--disable');
    });

    test('the release is fetched over https alone, a redirect included, and a redirect is followed', async () => {
        // Given - a release whose archive a `curl` fetches and a `tar` unpacks
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { sum: summed(archive), url: https },
        );
        const args = runner.asked()[0]?.args ?? [];
        const after = (flag: string): string | undefined => args[args.indexOf(flag) + 1];

        // Then - the protocols of the request and of every redirect are https, and curl follows a redirect
        expect([args.includes('--location'), after('--proto'), after('--proto-redir')]).toStrictEqual(
            [true, '=https', '=https'],
        );
    });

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
            { sum: summed(archive), url: https },
        );

        // Then - the folder was at 0700 when the fetch wrote into it, when the listing read it and when the unpack did
        expect(modes).toStrictEqual([0o700, 0o700, 0o700]);
    });

    test('the folder tart lands only once everything is placed, and holds the program as placed', async () => {
        // Given - a `curl` and a `tar` that each say whether a folder `tart` stands when they are run
        const seen: boolean[] = [];
        const runner = new Runner({
            '/usr/bin/curl': watching(archive, (inside) => {
                seen.push(existsSync(join(dirname(inside), 'tart')));
            }),
            '/usr/bin/tar': watching('a program\n', (inside) => {
                seen.push(existsSync(join(dirname(inside), 'tart')));
            }),
        });
        const folder = await disk();

        // When - the engine's own `tart` is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { sum: summed(archive), url: https },
        );

        // Then - none stood while the release was fetched, listed and unpacked, and it stands whole after
        expect([seen, folder.names(), new TextDecoder().decode(folder.holds(program).bytes)]).toStrictEqual([
            [false, false, false],
            ['tart'],
            'a program\n',
        ]);
    });

    test.each([
        ['an archive of too many entries', Array.from({ length: 513 }, () => listed).join(''), 'entries'],
        [
            'an entry of more than 128 MiB',
            '-rw-r--r--  0 someone staff 134217729 Jan  1 00:00 big\n',
            'entry',
        ],
        [
            'an archive of more than 256 MiB in all',
            Array.from(
                { length: 3 },
                () => '-rw-r--r--  0 someone staff 100000000 Jan  1 00:00 part\n',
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
                    { sum: summed(archive), url: https },
                ),
            );

            // Then - it is unplaced, no unpack ran, and nothing stays
            expect([
                installed,
                runner.asked().map((asked) => asked.args?.[0]),
                folder.names(),
            ]).toStrictEqual([unplaced.code, ['--disable', '-tzvf'], []]);
        },
    );

    test('an archive of 512 entries, none of 128 MiB and 256 MiB in all, is unpacked', async () => {
        // Given - a listing exactly at each bound: 512 entries, one of 128 MiB, 256 MiB in all
        const listing = `${'-rw-r--r--  0 someone staff 134217728 Jan  1 00:00 a\n-rw-r--r--  0 someone staff 134217728 Jan  1 00:00 b\n'}${Array.from({ length: 510 }, () => 'drwxr-xr-x  0 someone staff 0 Jan  1 00:00 d/\n').join('')}`;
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
                { sum: summed(archive), url: https },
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

        // When - the engine's own `tart` is opened
        const opened = await code(
            tart(
                context,
                { data: folder.root, files: folder.files, hosting, installs, runner },
                { sum: summed(archive), url: https },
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

    test('a place that holds anything already is never replaced, and nothing is fetched', async () => {
        // Given - a folder of data whose `tart` holds a file the engine never placed
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const empty = await disk();
        const folder = empty.lay('tart/left', 'left there\n', 0o600);

        // When - the engine's own `tart` is installed there
        const installed = await code(
            install(
                context,
                { data: folder.root, files: folder.files, runner },
                { sum: summed(archive), url: https },
            ),
        );

        // Then - it is refused, the file is as it was, and nothing ran
        expect([
            installed,
            new TextDecoder().decode(folder.holds('tart/left').bytes),
            runner.asked(),
        ]).toStrictEqual([unplaced.code, 'left there\n', []]);
    });

    test.each([
        ['the sum recorded at install', 'sealed', ''],
        ['no sum recorded', 'unsummed', tartUntrusted.code],
        ['a sum that is not one', 'not a sum', tartUntrusted.code],
        ['bytes of another sum', 'changed', tartUntrusted.code],
    ] as const)(
        'testTheEnginesOwnTartIsRunOnlyWhenItsSumWasRecordedAtInstall: %s',
        async (_, laid, want) => {
            // Given - the engine's own `tart` placed with the sum the case says
            const folder = await disk();
            if (laid === 'unsummed') {
                folder.lay(program, macho, 0o755);
            } else {
                sealed(folder);
            }
            if (laid === 'not a sum') {
                folder.lay(sumName, 'not a sum', 0o600);
            }
            if (laid === 'changed') {
                folder.lay(program, new Uint8Array([...macho, 0x01]), 0o755);
            }
            const runner = new Runner({ [binary]: { says: '[]' } });
            const installs = new HeldInstalls({ [binary]: ownTart() });

            // When - it is composed
            const composedAs = await code(
                own(context, { data, files: folder.files, hosting, installs, runner }),
            );

            // Then - only the sum recorded at install composes, and nothing runs before the sum is held
            expect([composedAs, runner.asked()]).toStrictEqual([want, []]);
        },
    );

    test('testAnInstallRecordsTheSumOfTheProgramItPlaced', async () => {
        // Given - a release whose archive unpacks to a program, a `curl` that fetches it and a `tar` that unpacks it
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const folder = await disk();

        // When - it is installed
        await install(
            context,
            { data: folder.root, files: folder.files, runner },
            { sum: summed(archive), url: https },
        );
        const recorded = folder.holds(sumName);

        // Then - the sum of the program placed is recorded beside it, writable by its owner alone
        expect([
            new TextDecoder().decode(recorded.bytes),
            recorded.there,
            bit(recorded.mode, 0o020) || bit(recorded.mode, 0o002),
        ]).toStrictEqual([hex(new TextEncoder().encode('a program\n')), true, false]);
    });
});
