import { mkdirSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { copying as foretold } from '../../../internal/application/copying.ts';
import { cleaned, copying, names } from '../__setup__/copying.ts';
import type { Copying } from '../__setup__/copying.ts';

const mebi = 1024 * 1024;

// value: a file of a size that takes no room on the disk.
function sparse(folder: string, name: string, size: number): void {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, name), '');
    truncateSync(join(folder, name), size);
}

async function refused(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'done';
    } catch (error) {
        return from(error).message;
    }
}

// value: what a copy answers, then what its plan does.
async function both(c: Copying, source: string, destination: string): Promise<readonly string[]> {
    const input = { destination, overwrite: 'true', source };
    return [
        await refused(c.copier.copy(background(), input)),
        await refused(foretold(c.copier, background(), input)),
    ];
}

afterAll(cleaned);

// invariant: what is past the bound of a copy is said by its name, once, its size and the limit, by the copy and by its
// plan alike.
describe('bound', () => {
    test('a file of this Mac past the bound is told by its name, its size and the limit', async () => {
        // Given - a film past the bound, and one a byte past it
        const c = await copying('real');
        sparse(join(c.mac, 'Downloads'), 'film.mov', 300 * mebi);
        sparse(join(c.mac, 'Downloads'), 'just.mov', 256 * mebi + 1);

        // When - each is copied into a machine, and foretold
        const film = await both(c, `${c.mac}/Downloads/film.mov`, 'build:.');
        const just = await both(c, `${c.mac}/Downloads/just.mov`, 'build:.');

        // Then - one sentence says it, and nothing is there
        const told = 'machine.too-big: Downloads/film.mov: 300 MiB, past the limit of 256 MiB';
        const near = 'machine.too-big: Downloads/just.mov: 256.1 MiB, past the limit of 256 MiB';
        expect([film, just]).toStrictEqual([
            [told, told],
            [near, near],
        ]);
        expect(names(c.homes.get('build') ?? '')).toStrictEqual([]);
    });

    test('a file of a machine past the bound is told the same way', async () => {
        // Given - a film past the bound in a machine
        const c = await copying('real');
        sparse(c.homes.get('build') ?? '', 'film.mov', 300 * mebi);

        // When - it is copied here, and foretold
        const said = await both(c, 'build:film.mov', `${c.mac}/Downloads`);

        // Then - one sentence says it, and nothing is here
        const told = 'machine.too-big: build:film.mov: 300 MiB, past the limit of 256 MiB';
        expect([said, names(join(c.mac, 'Downloads'))]).toStrictEqual([[told, told], []]);
    });

    test('a folder of this Mac whose files are past the bound together is told by its own name', async () => {
        // Given - a folder that one more file takes past the bound
        const c = await copying('real');
        sparse(join(c.mac, 'Movies'), 'one.mov', 2 * mebi);
        sparse(join(c.mac, 'Movies'), 'two.mov', 255 * mebi);

        // When - it is copied into a machine, and foretold
        const said = await both(c, `${c.mac}/Movies`, 'build:.');

        // Then - the folder is named, never the file
        const told = 'machine.too-big: Movies: it holds more than the limit of 256 MiB';
        expect(said).toStrictEqual([told, told]);
    });
});
