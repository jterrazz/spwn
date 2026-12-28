import { mkdirSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { cleaned, copying } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { copying as foretold } from '../../../internal/application/copying.ts';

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

// invariant: a file alone is copied whatever its size; a folder past the bound of a copy is said by its name, once, its size and the limit, by the copy and by its
// plan alike.
describe('bound', () => {
    test('a file alone has no bound, into a machine, over a big one and back', async () => {
        // Given - a film a byte past the bound of a folder, and another as big at each destination
        const c = await copying('real');
        const build = c.homes.get('build') ?? '';
        const size = 256 * mebi + 1;
        sparse(join(c.mac, 'Movies'), 'film.mov', size);
        for (const folder of [build, join(c.mac, 'Downloads')]) {
            sparse(folder, 'film.mov', size + 1);
        }

        // When - it is copied into a machine and foretold, and what landed is copied back and foretold
        const there = await both(c, `${c.mac}/Movies/film.mov`, 'build:film.mov');
        const back = await both(c, 'build:film.mov', `${c.mac}/Downloads/film.mov`);

        // Then - nothing is refused, and it is whole at both ends
        expect([...there, ...back]).toStrictEqual(['done', 'done', 'done', 'done']);
        expect(statSync(join(build, 'film.mov')).size).toBe(size);
        expect(statSync(join(c.mac, 'Downloads/film.mov')).size).toBe(size);
    }, 30_000);

    test('a folder of a machine past the bound is told by its name and the limit', async () => {
        // Given - a folder past the bound in a machine
        const c = await copying('real');
        sparse(join(c.homes.get('build') ?? '', 'films'), 'film.mov', 300 * mebi);

        // When - its copy here is foretold
        const said = await refused(
            foretold(c.copier, background(), {
                destination: `${c.mac}/Downloads`,
                overwrite: '',
                source: 'build:films',
            }),
        );

        // Then - one sentence says it
        expect(said).toBe('machine.too-big: build:films: 300 MiB, past the limit of 256 MiB');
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
