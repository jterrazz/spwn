import type { Installed, Installs } from '../../../../../engine/system/contract/local.ts';
import { leaf } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { tart } from '../../../composition.ts';
import { unplaced } from '../../../contract/modes.ts';
import { summed } from '../../../internal/infrastructure/tart/installed.ts';
import { install, pinned } from '../../../internal/infrastructure/tart/place.ts';
import { code } from '../../__setup__/contract.ts';
import { fetching, unpacking } from '../../__setup__/release.adapter.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { hosting } from '../__setup__/told.ts';

const context = background();

// value: the bytes of an archive of a release, as a proof pins them.
const archive = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80]);

const https = 'https://example.test/tart.tar.gz';

// value: a door of installs that finds no `tart` of the engine's own, so an open places one.
const placed = new Map<string, Installed>();
const none: Installs = {
    installed: async (_context, path) => {
        const found = placed.get(path);
        return await Promise.resolve(found);
    },
};

// value: what a failure says: its code and its subject, both empty when it answered.
async function failure(done: Promise<unknown>): Promise<readonly [string, string]> {
    try {
        await done;
    } catch (error) {
        const known = held(error);
        return [known?.mode.code ?? `not a failure: ${String(error)}`, known?.subject ?? ''];
    }
    return ['', ''];
}

describe('held', () => {
    test('a listing is asked with the owners as numbers, and a line whose owner says a size and a date is unread', async () => {
        // Given - a release whose listing has an owner that spells a small size and a date before the real ones
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking(
                'a program\n',
                '-rw-r--r--  0 9 Jan  1 00:00 x staff 134217729 Jan  1 00:00 big\n',
            ),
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

        // Then - the listing was asked with numbers for owners, the line is unread, and nothing was unpacked or stays
        expect([
            installed,
            runner.asked().map((asked) => asked.args?.[0]),
            folder.names(),
        ]).toStrictEqual([unplaced.code, ['--disable', '--numeric-owner'], []]);
    });

    test('the engine places the release this build pins, whatever its opener hands it', async () => {
        // Given - an engine with no `tart` of its own, and a release whose archive is pinned by the proof alone
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });
        const folder = await disk(leaf);
        const given = { data: folder.root, files: folder.files, hosting, installs: none, runner };

        // When - it is opened, handed that release beside what it is composed of
        // @ts-expect-error -- the composition takes no release: a proof hands one to the internal function alone
        const opened = await code(tart(context, given, { sum: summed(archive), url: https }));

        // Then - the release fetched is the pinned one, whose sum the proof's bytes do not have, so nothing is placed
        expect([opened, runner.asked()[0]?.args?.at(-1), folder.names()]).toStrictEqual([
            unplaced.code,
            pinned.url,
            [],
        ]);
    });

    test('a folder of a placing that is a link is unplaced, naming the folder, and nothing it points at is touched', async () => {
        // Given - a link named as a folder a placing leaves, to a folder that holds a file
        const folder = await disk(leaf);
        folder.lay('elsewhere/kept', 'kept\n', 0o644);
        folder.link('tart.placing-x', 'elsewhere');
        const runner = new Runner({
            '/usr/bin/curl': fetching(archive),
            '/usr/bin/tar': unpacking('a program\n'),
        });

        // When - the engine's own `tart` is opened
        const said = await failure(
            tart(context, {
                data: folder.root,
                files: folder.files,
                hosting,
                installs: none,
                runner,
            }),
        );

        // Then - it is unplaced naming the folder, the file the link points at stays, and nothing was fetched
        expect([said, folder.there('elsewhere/kept'), runner.asked()]).toStrictEqual([
            [unplaced.code, 'tart.placing-x'],
            true,
            [],
        ]);
    });
});
