import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, updating } from '../../../__tests__/plugin/asked.ts';
import { one, paired, plugins, two } from '../../../__tests__/plugin/ownership/paired.ts';

afterEach(settled);

describe('steps', () => {
    // invariant: a surface that finds an update already running says which app it is at, by the operation's step alone.
    test.each(['apt', 'brew'] as const)(
        '%s: an update tells each plugin it begins as a step of its operation, and an install tells none',
        async (by) => {
            // Given - two plugins of one package each, both behind
            const told: string[] = [];
            const { dev, released, again } = paired(by, plugins(by, false, true));
            dev.commandContext = progressingOn(background(), {
                measure: () => undefined,
                step: (name) => {
                    told.push(name);
                },
            });
            await dev.command(...installing(one, two));
            const installed = told.splice(0);
            await released();

            // When - both are updated, then one whose copy was changed by hand
            const [exit] = await dev.command(...updating(two));
            const alone = told.splice(0);
            await released();
            again(by === 'apt' ? 'tool' : 'jq');
            const [left] = await dev.command(...updating(one));

            // Then - the plugin asked is told once, and the copy left is never told as begun
            expect([exit, left, installed]).toStrictEqual([0, 0, []]);
            expect(alone).toStrictEqual([`update ${two}`]);
            expect(told).toStrictEqual([]);
        },
    );

    // invariant: a failure half way names what was already moved, or nobody can say what an update left behind.
    test('an update that stops at its second plugin says the first was updated before it', async () => {
        // Given - two plugins behind, the package of the second refused by its manager
        const { dev, released } = paired('apt', plugins('apt', false, true));
        await dev.command(...installing(one, two));
        await released();
        const { run } = dev;
        let upgrades = 0;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const said = wordsOf(args).join(' ');
                const acts = said.includes('--only-upgrade') && !said.includes(' --print-uris ');
                upgrades += acts ? 1 : 0;
                return acts && upgrades === 2 ? { exit: 100, output: '' } : await run(...args);
            },
        });

        // When - both are updated
        const [exit, , said] = await dev.command(...updating());

        // Then - the first is named as done, and one that fails at its first names none
        expect(exit).not.toBe(0);
        expect(said).toEndWith(`(exit 100); updated before it: ${one}`);
    });
});
