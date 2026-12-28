import { settled } from '@spwn/test/double';

import { recordedOf, withDocuments } from '../../../../../extension/filed.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, removal } from '../../../__tests__/plugin/asked.ts';
import { recordOf } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const context = background();
const say = '@fleet/say';
const tell = '@fleet/tell';

function manifest(method: string): string {
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${method}\n`;
}

// value: an Ubuntu where Spwn installed a package of Bun and one of apt, its trace empty; and Bun that lists nothing
// while its folders stand, as with no lock (`silent`), or as before.
async function installed() {
    const beside = new Map([
        [say, manifest('bun: cowsay')],
        [tell, manifest('apt: tree')],
    ]);
    const dev = inWorld('linux', { beside, store: true });
    dev.held.add('bun');
    await dev.command(...installing(say));
    await dev.command(...installing(tell));
    dev.ran.splice(0);
    const silent = (now: boolean) => {
        dev.held[now ? 'add' : 'delete']('bun-no-lock');
    };
    return { dev, silent };
}

const kept = `${say}: nothing is done with bun: the lock file of its global packages is missing`;
const again = 'Spwn keeps its record: remove it again once bun answers';

// invariant: a removal beside a manager that cannot say what it holds takes nothing and forgets nothing.
describe('mute', () => {
    afterEach(settled);

    // invariant: the record is all that says whose copy it is, so it goes only once the manager can answer.
    test('is refused with the record kept, and removes the package once the manager answers', async () => {
        // Given - a package of Bun, and Bun that lists nothing
        const { dev, silent } = await installed();
        silent(true);
        const before = await recordOf(dev.shelf, context, say);

        // When - it is removed, then removed again once Bun answers
        const [first, , error] = await dev.command(...removal(say));
        const [after, there] = [
            await recordOf(dev.shelf, context, say),
            dev.held.has('bun:cowsay@1.0.0'),
        ];
        silent(false);
        const [second] = await dev.command(...removal(say));
        const last = await recordOf(dev.shelf, context, say);

        // Then - the first said why and changed nothing, the second took the package and the record
        expect([first === 0, there, after]).toStrictEqual([false, true, before]);
        expect([error.includes(kept), error.includes(again)]).toStrictEqual([true, true]);
        expect([second, dev.held.has('bun:cowsay@1.0.0'), last]).toStrictEqual([
            0,
            false,
            undefined,
        ]);
    });

    test('takes the record of a manager that is no longer on the machine', async () => {
        // Given - a package of Bun, and Bun taken off by hand
        const { dev } = await installed();
        dev.held.delete('bun');

        // When - its plugin is removed
        const [exit] = await dev.command(...removal(say));

        // Then - nothing keeps it there
        expect([exit, await recordOf(dev.shelf, context, say)]).toStrictEqual([0, undefined]);
    });

    // invariant: the record of each key keeps what stays, or no later apply would try it again.
    test.each(['plugins', 'packs'])(
        'keeps the plugin in the record of `%s`, and takes back the others',
        async (name) => {
            // Given - a file whose key names neither plugin any more, and Bun that lists nothing
            const { dev, silent } = await installed();
            silent(true);
            const names = JSON.stringify([say, tell]);
            const filed = withDocuments(context, new Map([[name, '[]']]), new Map([[name, names]]));

            // When - the file is planned to take back what it left
            const key = dev.part.keys?.find((one) => one.name === name);
            const plan = await key?.prepare?.(filed, dev, '[]', [say, tell]);

            // Then - only the other goes, the one left is said, and the next apply still finds it
            expect(plan?.removes.map((one) => one.item)).toStrictEqual([tell]);
            expect(plan?.notices).toStrictEqual([expect.stringContaining(kept)]);
            expect(plan === undefined ? '' : recordedOf(plan)).toBe(JSON.stringify([say]));
        },
    );
});
