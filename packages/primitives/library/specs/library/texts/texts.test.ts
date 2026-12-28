import { background } from '@spwn/core/kernel/confirmation/context';

import { Clones } from '../../../__tests__/library/clones.adapter.ts';
import type { Copies } from '../../../__tests__/library/copies.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { followedOf, yoursOf } from '../../../__tests__/library/held.ts';
import { reachable, shipped, tools } from '../../../__tests__/library/sources.ts';
import { Library } from '../../../internal/application/library.ts';

const context = background();

// value: a Library that follows the repository of tools as `acme`, whose copy says each time it is opened.
async function followed(): Promise<{ readonly library: Library; readonly opened: string[] }> {
    const copies: Copies = reachable();
    await copies.fetch(context, 'acme', tools);
    const opened: string[] = [];
    const counted = {
        changed: copies.changed,
        fetch: copies.fetch,
        tree: async (...asked: Parameters<Copies['tree']>) => {
            opened.push(asked[1]);
            return await copies.tree(...asked);
        },
    };
    const sources = [{ address: tools, commit: 'c1', folder: '', name: 'acme' }];
    const library = new Library({
        clones: new Clones(),
        copies: counted,
        followed: followedOf(sources, false),
        shipped: shipped(),
        yours: yoursOf(new Mapped(), new Map(), false),
    });
    return { library, opened };
}

describe('texts', () => {
    test('one entry of a shared source, and the file of every plugin, each open that source once', async () => {
        // Given - a Library that ships a plugin and follows a source that holds another
        const { library, opened } = await followed();

        // When - an entry is shown whole, then the file of every plugin is read
        const [files] = await library.files(context, '@acme/lint');
        const once = opened.splice(0);
        const texts = await library.texts(context, 'plugin', (_name, error) => {
            throw error;
        });

        // Then - each read opened the source once, and every plugin is there by its name
        expect([...files.keys()]).toStrictEqual(['plugins/lint.yaml']);
        expect([once, opened]).toStrictEqual([['acme'], ['acme']]);
        expect(
            [...texts].map(([name, raw]) => [name, new TextDecoder().decode(raw)]),
        ).toStrictEqual([
            ['@spwn/git', 'kind: plugin\nsummary: Git.\n'],
            ['@acme/lint', 'kind: plugin\nsummary: Lint.\n'],
        ]);
    });
});
