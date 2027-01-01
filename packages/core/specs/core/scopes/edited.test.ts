import { settled } from '@spwn/test/double';

import { strict } from '../../../extension/strict.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import { released } from '../__setup__/machines.ts';
import { gift, guards, kept, manages, says, scoped } from './__setup__/scoped.ts';

const encoder = new TextEncoder();
const head = "kind: machinefile\nsummary: 'Dev.'\npoem: hello\n";
const on = ['--on', 'dev'];

// value: dev, which follows a file of an open folder read live, its plan shown with no scope, and what edits the file to
// ask for both keys once it was read so many times more.
async function following() {
    const folder = { edited: Number.POSITIVE_INFINITY, reads: 0 };
    const fleet = await scoped('', undefined, {
        besides: () => ({
            library: async (_context, name) => {
                folder.reads += 1;
                const text = folder.reads > folder.edited ? `${head}${manages}${guards}` : head;
                return await Promise.resolve([encoder.encode(text), name === '@own/dev'] as const);
            },
        }),
    });
    await fleet.run('machinefile', 'follow', ...on, '@own/dev');
    const planned = async () => {
        const [, out] = await fleet.run('machinefile', 'plan', ...on);
        return strict(out, plan);
    };
    const shown = await planned();
    const edit = (after: number) => {
        folder.edited = folder.reads + after;
    };
    const apply = async () =>
        await fleet.run('machinefile', 'apply', ...on, '--seen', shown.digest, '--yes');
    return { apply, edit, fleet, folder, planned, shown };
}

afterEach(settled);

describe('edited', () => {
    afterEach(released);

    test('a file of an open folder edited after its plan is refused, and its scope waits for a plan that shows it', async () => {
        // Given - a plan with no scope, then the file asks for both keys
        const { apply, edit, fleet, planned, shown } = await following();
        edit(0);

        // When - the plan shown is applied, and the file planned again
        const [exit, , said] = await apply();
        const after = await planned();

        // Then - nothing was given, and the next plan says the scope first
        expect(says(shown)).toStrictEqual(['say hello']);
        expect([exit === 0, await kept(fleet)]).toStrictEqual([false, []]);
        expect(said).toContain('machinefile.plan-changed');
        expect(says(after)[0]).toContain(gift);
    });

    test('a file edited at any moment of the apply gives nothing the plan did not show', async () => {
        // Given - how many times an apply reads the file
        const { apply, folder } = await following();
        const before = folder.reads;
        const [exit] = await apply();
        const reads = folder.reads - before;

        // When - the file changes before each of those reads in turn
        const given = [];
        for (let after = 0; after < reads; after += 1) {
            const one = await following();
            one.edit(after);
            await one.apply();
            given.push(...(await kept(one.fleet)));
        }

        // Then - no apply gave either key
        expect([exit, reads > 0, given]).toStrictEqual([0, true, []]);
    });
});
