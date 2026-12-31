import { background } from '@spwn/core/kernel/confirmation/context';
import { held as failure } from '@spwn/core/kernel/failure/failure';

import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { foldersOf, followedOf, yoursOf } from '../../../__tests__/library/held.ts';
import { reachable, shipped, tools } from '../../../__tests__/library/sources.ts';
import type { Source } from '../../../internal/application/gateway/gateways.ts';
import { Library } from '../../../internal/application/library.ts';

const context = background();

const copy: Source = { address: tools, commit: 'c0', folder: '', name: 'tools' };
const folder: Source = { name: 'fleet', path: '/work/fleet' };

// value: a Library that follows those sources, over a folder that stands at `/work/fleet`.
function following(...sources: readonly Source[]) {
    const copies = reachable();
    const followed = followedOf(sources, false);
    const yours = yoursOf(new Mapped({}), new Map(), false);
    const folders = foldersOf({ '/work/fleet': new Mapped() });
    const library = new Library({ copies, folders, followed, shipped: shipped(), yours });
    return { copies, followed, library };
}

async function refusal(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'none';
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
}

describe('plans', () => {
    test('an update names the address it fetches, passes over a folder, and fetches nothing', async () => {
        // Given - a folder, and a copy whose repository moved
        const { copies, followed, library } = following(copy, folder);

        // When - an update of every source is foretold
        const plan = await library.updating(context, { name: '' });
        const after = await followed.list(context);

        // Then - the copy alone is named, nothing was fetched, and both stand where they did
        expect(plan).toStrictEqual({
            steps: [
                `Fetch ${tools}, and move tools from c0 to the commit found there`,
                'Which files of tools change is not known: a plan fetches nothing',
            ],
            writes: ['sources.followed/tools', 'the copy of tools'],
        });
        expect(copies.held.size).toBe(0);
        expect(after).toStrictEqual([folder, copy]);
    });

    test('an update of no address at all changes nothing', async () => {
        // Given - a Library that follows a folder alone, and one that follows none
        const folders = following(folder);
        const none = following();

        // When - an update of each is foretold
        const plans = [
            await folders.library.updating(context, { name: '' }),
            await none.library.updating(context, { name: '' }),
        ];

        // Then - each says so
        const nothing = {
            steps: ['Change nothing: this Mac follows no source at an address'],
            writes: [],
        };
        expect(plans).toStrictEqual([nothing, nothing]);
    });

    test('an update is refused by its plan where the update is', async () => {
        // Given - a folder, which is read as it is
        const { library } = following(folder);

        // When - it is foretold and asked, and so is a source nobody follows
        const live = [
            await refusal(library.updating(context, { name: 'fleet' })),
            await refusal(library.update(context, { name: 'fleet' })),
        ];
        const unknown = [
            await refusal(library.updating(context, { name: 'ghost' })),
            await refusal(library.update(context, { name: 'ghost' })),
        ];

        // Then - both are refused alike
        expect(live).toStrictEqual(['library.read-live', 'library.read-live']);
        expect(unknown).toStrictEqual(['library.not-followed', 'library.not-followed']);
    });
});
