import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import { fetching, unpacking } from '../../../__tests__/environment/release.adapter.ts';
import { release as archived } from '../../../__tests__/environment/released.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { HeldInstalls } from '../../../__tests__/hypervisor/installs.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import {
    hex,
    hosting,
    macho,
    ownTart,
    program,
    sealed,
    sumName,
} from '../../../__tests__/hypervisor/told.ts';
import { tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';
import { install, pinned } from '../../../internal/infrastructure/tart/place.ts';

const context = background();

// value: the bytes of an archive of a release, as a proof hands them.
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

function bit(mode: number, value: number): boolean {
    return Math.trunc(mode / value) % 2 === 1;
}

describe('place', () => {
    test('a different valid archive at the same URL is refused before even listing it', async () => {
        // Given - two real gzip archives with different contents
        const release = { url: https, digest: hex(archived('reviewed')) };
        const runner = new Runner({
            '/usr/bin/curl': fetching(archived('changed')),
            '/usr/bin/tar': unpacking('changed'),
        });
        const folder = await disk();
        folder.lay('neighbor', 'untouched', 0o600);

        // When - the URL serves the second archive
        const installed = await code(
            install(context, { data: folder.root, files: folder.files, runner }, release),
        );

        // Then - tar never runs and only the neighbor remains
        expect([
            installed,
            runner.asked().map((one) => one.program),
            folder.names(),
            new TextDecoder().decode(folder.holds('neighbor').bytes),
        ]).toStrictEqual([unplaced.code, ['/usr/bin/curl'], ['neighbor'], 'untouched']);
    });

    test.each([
        ['the bytes its release serves', archive, 'a program\n', ''],
        [
            'other bytes its release serves another day',
            new Uint8Array([...archive, 0x0a]),
            'a program\n',
            unplaced.code,
        ],
        ['a fetch that fails', undefined, 'a program\n', unplaced.code],
        ['an unpack that fails', archive, undefined, unplaced.code],
    ] as const)(
        'testTheEnginesOwnTartIsPlacedFromItsReleaseAlone: %s',
        async (_, fetched, unpacked, want) => {
            // Given - a release by its address, a `curl` that fetches what the case says, and a `tar`
            const release = { url: https, digest: hex(archive) };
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

            // Then - placed from what its address served, fetched to a file over https and unpacked from it; else no folder
            expect([
                pinned.digest,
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
                    ...(fetched === archive
                        ? [
                              [
                                  '/usr/bin/tar',
                                  ['PATH=/usr/bin:/bin:/usr/sbin:/sbin'],
                                  ['--numeric-owner', '-tzvf', '<data>/<staging>/tart.tar.gz'],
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
            { url: https, digest: hex(archive) },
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
            { url: https, digest: hex(archive) },
        );
        const args = runner.asked()[0]?.args ?? [];
        const after = (flag: string): string | undefined => args[args.indexOf(flag) + 1];

        // Then - the protocols of the request and of every redirect are https, and curl follows a redirect
        expect([
            args.includes('--location'),
            after('--proto'),
            after('--proto-redir'),
        ]).toStrictEqual([true, '=https', '=https']);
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
                { url: https, digest: hex(archive) },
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
            { url: https, digest: hex(archive) },
        );
        const recorded = folder.holds(sumName);

        // Then - the sum of the program placed is recorded beside it, writable by its owner alone
        expect([
            new TextDecoder().decode(recorded.bytes),
            recorded.there,
            bit(recorded.mode, 0o020) || bit(recorded.mode, 0o002),
        ]).toStrictEqual([hex(new TextEncoder().encode('a program\n')), true, false]);
    });

    test('a placing sums the archive and the program where they lie, and never asks for the bytes of either', async () => {
        // Given - a release, and a door of files that says each name it is asked the bytes of
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const folder = await disk();
        const { files } = folder;
        const read = files.read.bind(files);
        const reads: string[] = [];
        Object.defineProperty(files, 'read', {
            value: async (asked: Context, name: string, most: number) => {
                reads.push(name);
                return await read(asked, name, most);
            },
        });

        // When - it is installed through that door
        await install(
            context,
            { data: folder.root, files, runner },
            { url: https, digest: hex(archive) },
        );

        // Then - it is placed with its sum, its archive is gone, and no bytes of it were asked for
        expect([
            new TextDecoder().decode(folder.holds(sumName).bytes),
            folder.holds('tart/tart.tar.gz').there,
            reads,
        ]).toStrictEqual([hex(new TextEncoder().encode('a program\n')), false, []]);
    });
});
