import { Database } from 'bun:sqlite';
import { chmodSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

import { compose, disk } from '../../../composition.ts';
import {
    held,
    names,
    rowsIn,
} from '../../../internal/infrastructure/sqlite/__tests__/support/held.ts';

// value: the memory the code of v0.2.0 made (commit 1a4ecfc1ac), byte for byte, with its own follow of a clone, of a
// clone read below a folder of it, and of an address. No folder it names stands on any Mac.
const left = join(import.meta.dirname, '__fixtures__/released-0.2.0.db');

type Laid = { readonly dir: string; readonly place: ReturnType<typeof held>['place'] };

// value: a copy of that memory where an engine opens its own, with rows written in it beside its own.
function laid(extra: Readonly<Record<string, string>> = {}): Laid {
    const { dir, place } = held();
    const file = join(dir, 'memory.db');
    copyFileSync(left, file);
    chmodSync(file, 0o600);
    const database = new Database(file);
    for (const [key, text] of Object.entries(extra)) {
        database.run('INSERT INTO row VALUES (?, ?, ?)', [
            'sources.followed',
            key,
            new TextEncoder().encode(text),
        ]);
    }
    database.close();
    return { dir, place };
}

// invariant: the guard of what v0.2.0 wrote of its sources, deleted the day no Mac runs v0.2.0.
describe('followed', () => {
    test('the clones v0.2.0 followed come forward as folders, though neither stands, and its address as it was', async () => {
        // Given - the memory v0.2.0 left, and this build's
        const { dir, place } = laid();
        const before = rowsIn(join(dir, 'memory.db'));
        const memory = compose({ driver: disk, stores: [] });

        // When - this build opens it twice
        const close = await memory.open(place);
        await close();
        const first = rowsIn(join(dir, 'memory.db'));
        const again = await memory.open(place);
        await again();

        // Then - two folders, one address byte for byte, the same at each opening
        expect(first).toStrictEqual([
            'sources.followed/fleet={"kind":"source","name":"fleet","given":"/Users/example/Developer/estate/infra/fleet"}',
            'sources.followed/harbour={"kind":"source","name":"harbour","given":"/Users/example/Developer/harbour"}',
            ...before.filter((row) => row.startsWith('sources.followed/shared=')),
        ]);
        expect(first).toHaveLength(before.length);
        expect(rowsIn(join(dir, 'memory.db'))).toStrictEqual(first);

        // Then - the memory v0.2.0 left is kept beside this one
        const copy = names(dir)
            .split(' ')
            .find((name) => name.includes('.bak'));
        expect(rowsIn(join(dir, copy ?? 'none'))).toStrictEqual(before);
    });

    test('a record that reads as no source is left byte for byte, and the others still come forward', async () => {
        // Given - rows no build should have written, beside those of v0.2.0
        const damaged = { broken: '{"kind":"source","clone":', odd: '{"kind":"source","clone":7}' };
        const { dir, place } = laid(damaged);
        const memory = compose({ driver: disk, stores: [] });

        // When - this build opens it
        const close = await memory.open(place);
        await close();

        // Then - each stands as it was, and the folder reads
        const rows = rowsIn(join(dir, 'memory.db'));
        expect(rows).toContain(`sources.followed/broken=${damaged.broken}`);
        expect(rows).toContain(`sources.followed/odd=${damaged.odd}`);
        expect(rows).toContain(
            'sources.followed/harbour={"kind":"source","name":"harbour","given":"/Users/example/Developer/harbour"}',
        );
    });
});
