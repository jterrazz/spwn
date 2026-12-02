import { real } from '@spwn/test/cell';
import { settled } from '@spwn/test/double';

import { tarGz } from '../../../../../engine/system/specs/files/__setup__/archives.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { unplaced } from '../../../contract/modes.ts';
import { programName, summed, sumName } from '../../../internal/infrastructure/tart/installed.ts';
import { archiveName, install, placeName } from '../../../internal/infrastructure/tart/place.ts';
import { code } from '../__setup__/contract.ts';
import { diskIn } from '../__setup__/disk.ts';
import { fetching, realBut } from '../__setup__/release.adapter.ts';

const https = 'https://example.test/tart.tar.gz';

// value: a release as `tart` publishes one, a gzipped tar of the app, its program holding the words handed.
function release(words: string): Uint8Array {
    return tarGz(
        { name: 'tart.app/' },
        { name: 'tart.app/Contents/' },
        { name: 'tart.app/Contents/MacOS/' },
        { body: words, name: 'tart.app/Contents/MacOS/tart', runs: true },
    );
}

// invariant: the engine's own `tart` is placed from its gzipped release by the computer's own `tar`, from the file the
// release was fetched to: the bytes of a real gzip, which are no text, never pass through what a program says.
real.describe('released', { on: ['linux', 'macos'] }, (box) => {
    afterEach(settled);

    test('a gzipped release is unpacked by the real tar from the file it was fetched to, and its program placed', async () => {
        // Given - a gzipped release pinned by its sum, a `curl` that fetches it to its file, and the computer's `tar`
        const archive = release('a program\n');
        const folder = await diskIn(box.folder);
        const runner = realBut(fetching(archive));

        // When - the engine's own `tart` is installed from it
        const installed = await code(
            install(
                background(),
                { data: folder.root, files: folder.files, runner },
                { sum: summed(archive), url: https },
            ),
        );

        // Then - the program is placed whole and runnable, its sum recorded beside it, and the archive taken away
        const placed = folder.holds(programName);
        expect([
            installed,
            new TextDecoder().decode(placed.bytes),
            placed.mode % 0o200 >= 0o100,
            new TextDecoder().decode(folder.holds(sumName).bytes),
            folder.there(archiveName),
        ]).toStrictEqual([
            '',
            'a program\n',
            true,
            summed(new TextEncoder().encode('a program\n')),
            false,
        ]);
    });

    test('a gzipped release whose program is cut short is unplaced by the real tar, and nothing lands', async () => {
        // Given - the first half of a gzipped release, pinned by its own sum, so the sum holds and the unpack fails
        const whole = release('a program\n');
        const cut = whole.slice(0, Math.floor(whole.length / 2));
        const folder = await diskIn(box.folder);
        const runner = realBut(fetching(cut));

        // When - the engine's own `tart` is installed from it
        const installed = await code(
            install(
                background(),
                { data: folder.root, files: folder.files, runner },
                { sum: summed(cut), url: https },
            ),
        );

        // Then - it is unplaced, and no folder `tart` is left
        expect([installed, folder.there(placeName)]).toStrictEqual([unplaced.code, false]);
    });
});
