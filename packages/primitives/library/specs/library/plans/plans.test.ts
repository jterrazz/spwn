import { background } from '@spwn/core/kernel/confirmation/context';
import { held as failure } from '@spwn/core/kernel/failure/failure';

import { Clones } from '../../../__tests__/library/clones.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { followedOf, yoursOf } from '../../../__tests__/library/held.ts';
import { reachable, shipped, tools } from '../../../__tests__/library/sources.ts';
import type { Source } from '../../../internal/application/gateway/gateways.ts';
import { Library } from '../../../internal/application/library.ts';

const context = background();
const fleet = 'git@github.com:acme/fleet.git';

const copy: Source = { address: tools, commit: 'c0', folder: '', name: 'tools' };
const clone: Source = {
    address: fleet,
    clone: '/work/fleet',
    commit: 'f0',
    folder: '',
    name: 'fleet',
};

function fmt(summary: string): Mapped {
    return new Mapped({ 'plugins/fmt.yaml': `kind: plugin\nsummary: ${summary}.\n` });
}

// value: a Library that follows those sources; the clone at `/work/fleet` moved from f0 to f1, where one file changed.
function following(...sources: readonly Source[]) {
    const clones = new Clones();
    const kept = {
        commits: new Map([
            ['f0', fmt('Old')],
            ['f1', fmt('New')],
        ]),
        foreign: false,
        head: 'f1',
        origin: fleet,
    };
    clones.held.set('/work/fleet', kept);
    const copies = reachable();
    const followed = followedOf(sources, false);
    const yours = yoursOf(new Mapped({}), new Map(), false);
    const library = new Library({ clones, copies, followed, shipped: shipped(), yours });
    return { copies, followed, kept, library };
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
    test('an update names the files of a clone, says a copy is unknown until fetched, and fetches nothing', async () => {
        // Given - a clone that moved, and a copy whose repository did
        const { copies, followed, library } = following(copy, clone);

        // When - an update of every source is foretold
        const plan = await library.updating(context, { name: '' });
        const after = await followed.list(context);

        // Then - the file of the clone is named, nothing was fetched, and both stand where they did
        expect(plan).toStrictEqual({
            steps: [
                'Move fleet from f0 to f1, where /work/fleet stands: 1 file differs',
                'Take @fleet plugins/fmt.yaml as it is there',
                `Fetch ${tools}, and move tools from c0 to the commit found there`,
                'Which files of tools change is not known: a plan fetches nothing',
            ],
            writes: ['sources.followed/fleet', 'sources.followed/tools', 'the copy of tools'],
        });
        expect(copies.held.size).toBe(0);
        expect(after).toStrictEqual([clone, copy]);
    });

    test('a clone that did not move is left, and no source at all changes nothing', async () => {
        // Given - a clone followed where it stands, and a Library that follows none
        const still = following({ ...clone, commit: 'f1' });
        const none = following();

        // When - an update of each is foretold
        const left = await still.library.updating(context, { name: 'fleet' });
        const nothing = await none.library.updating(context, { name: '' });

        // Then - each says so
        expect(left.steps).toStrictEqual(['Leave fleet as it is, at f1, where /work/fleet stands']);
        expect(nothing).toStrictEqual({
            steps: ['Change nothing: this Mac follows no shared source'],
            writes: [],
        });
    });

    test('an update is refused by its plan where the update is', async () => {
        // Given - a clone that now comes from elsewhere
        const { kept, library } = following(clone);
        kept.origin = 'git@github.com:acme/strange.git';

        // When - it is foretold and asked, and so is a source nobody follows
        const moved = [
            await refusal(library.updating(context, { name: 'fleet' })),
            await refusal(library.update(context, { name: 'fleet' })),
        ];
        const unknown = [
            await refusal(library.updating(context, { name: 'ghost' })),
            await refusal(library.update(context, { name: 'ghost' })),
        ];

        // Then - both are refused alike
        expect(moved).toStrictEqual(['library.taken', 'library.taken']);
        expect(unknown).toStrictEqual(['library.not-followed', 'library.not-followed']);
    });
});
