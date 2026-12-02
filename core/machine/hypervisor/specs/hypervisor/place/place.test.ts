import { gzipSync } from 'node:zlib';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { summed } from '../../../internal/infrastructure/tart/installed.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';
import { install, pinned } from '../../../internal/infrastructure/tart/place.ts';
import { code } from '../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, data } from '../__setup__/model.adapter.ts';
import { Runner } from '../__setup__/runner.adapter.ts';
import { hex, hosting, macho, ownTart, program, sealed, sumName } from '../__setup__/told.ts';

const context = background();
const encoder = new TextEncoder();

function field(block: Uint8Array, at: number, width: number, value: string): void {
    block.set(encoder.encode(value).subarray(0, width), at);
}

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

function header(name: string, mode: number, size: number): Uint8Array {
    const block = new Uint8Array(512);
    field(block, 0, 100, name);
    field(block, 100, 8, octal(mode, 8));
    field(block, 108, 8, octal(0, 8));
    field(block, 116, 8, octal(0, 8));
    field(block, 124, 12, octal(size, 12));
    field(block, 136, 12, octal(0, 12));
    field(block, 148, 8, '        ');
    field(block, 156, 1, name.endsWith('/') ? '5' : '0');
    field(block, 257, 8, 'ustar\u000000');
    const sum = block.reduce((total, one) => total + one, 0);
    field(block, 148, 8, octal(sum, 7));
    return block;
}

// value: a tar of ustar headers holding the program of `tart.app` and its folders: its every byte is text when the
// program's is, as a runner that reads what a program says as text hands it back whole.
function tarred(content: string): Uint8Array {
    const body = encoder.encode(content);
    const blocks = [
        ...['tart.app/', 'tart.app/Contents/', 'tart.app/Contents/MacOS/'].map((folder) =>
            header(folder, 0o755, 0),
        ),
        header('tart.app/Contents/MacOS/tart', 0o755, body.length),
        body,
        new Uint8Array((512 - (body.length % 512)) % 512),
        new Uint8Array(1024),
    ];
    const whole = new Uint8Array(blocks.reduce((total, one) => total + one.length, 0));
    let at = 0;
    for (const block of blocks) {
        whole.set(block, at);
        at += block.length;
    }
    return whole;
}

// value: the same tar gzipped, as the release of `tart` is: bytes that are no text.
function gzipped(content: string): Uint8Array {
    return new Uint8Array(gzipSync(tarred(content)));
}

// value: what a runner hands back of bytes a program said: their text, each byte that is none read as U+FFFD.
function said(bytes: Uint8Array): string {
    return new TextDecoder().decode(bytes);
}

const https = 'https://example.test/tart.tar.gz';

function bit(mode: number, value: number): boolean {
    return Math.trunc(mode / value) % 2 === 1;
}

describe('place', () => {
    test.each([
        ['the pinned bytes', said(tarred('a program\n')), 0, ''],
        ['bytes of another sum', `${said(tarred('a program\n'))}\n`, 0, unplaced.code],
        ['a fetch that fails', '', 22, unplaced.code],
    ] as const)(
        'testTheEnginesOwnTartIsPlacedFromItsPinnedReleaseAlone: %s',
        async (_, output, exit, want) => {
            // Given - a release pinned to the sum of a tar, and a `curl` that hands what the case says
            const release = { sum: summed(tarred('a program\n')), url: https };
            const runner = new Runner({
                '/usr/bin/curl': {
                    exits: exit,
                    fails: exit === 0 ? '' : 'curl: (22) The requested URL returned error: 404',
                    says: output,
                },
            });
            const folder = await disk();

            // When - the engine's own `tart` is installed from it
            const installed = await code(install(context, runner, folder.files, release));
            const placed = folder.holds(program);

            // Then - it is placed, runnable, from the pinned bytes alone, fetched over https alone with the system's PATH
            expect([
                pinned.sum,
                pinned.url.endsWith('/2.42.0/tart.tar.gz'),
                installed,
                placed.there,
                placed.there && bit(placed.mode, 0o100),
                runner
                    .asked()
                    .map((asked) => [
                        asked.env,
                        asked.args?.includes('=https'),
                        asked.args?.at(-1),
                    ]),
            ]).toStrictEqual([
                'a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf',
                true,
                want,
                want === '',
                want === '',
                [[['PATH=/usr/bin:/bin:/usr/sbin:/sbin'], true, https]],
            ]);
        },
    );

    test('a gzipped release, handed back by the runner as text, places nothing', async () => {
        // Given - a release pinned to the sum of a gzipped tar, as the release of `tart` is, and a `curl` that says it
        const archive = gzipped('a program\n');
        const runner = new Runner({ '/usr/bin/curl': { says: said(archive) } });
        const folder = await disk();

        // When - the engine's own `tart` is installed from it
        const installed = await code(
            install(context, runner, folder.files, { sum: summed(archive), url: https }),
        );

        // Then - the text the runner hands is of another sum: nothing is placed
        expect([installed, folder.holds(program).there, folder.holds(sumName).there]).toStrictEqual(
            [unplaced.code, false, false],
        );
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
        // Given - a release whose tar holds a program, and a `curl` that hands it
        const archive = tarred('a program\n');
        const runner = new Runner({ '/usr/bin/curl': { says: said(archive) } });
        const folder = await disk();

        // When - it is installed
        await install(context, runner, folder.files, { sum: summed(archive), url: https });
        const recorded = folder.holds(sumName);

        // Then - the sum of the program placed is recorded beside it, writable by its owner alone
        expect([
            new TextDecoder().decode(recorded.bytes),
            recorded.there,
            bit(recorded.mode, 0o020) || bit(recorded.mode, 0o002),
        ]).toStrictEqual([hex(new TextEncoder().encode('a program\n')), true, false]);
    });
});
