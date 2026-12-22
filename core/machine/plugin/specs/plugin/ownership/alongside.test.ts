import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../contract/documents.ts';
import { installing, removal, updating } from '../__setup__/asked.ts';
import { names, paired } from './__setup__/pair.adapter.ts';
import type { By } from './__setup__/pair.adapter.ts';

const one = '@fleet/one';
const two = '@fleet/two';

// value: the two packages of a manager, as one plugin names them or as two do, in both orders.
function plugins(by: By, turned: boolean, apart: boolean): ReadonlyMap<string, readonly string[]> {
    const asked = turned ? names[by].toReversed() : [...names[by]];
    return apart || by === 'brew'
        ? new Map([
              [one, asked.slice(0, 1)],
              [two, asked.slice(1)],
          ])
        : new Map([[one, asked]]);
}

const cases = [
    ['apt', 'one plugin', false, false],
    ['apt', 'one plugin, turned', true, false],
    ['apt', 'two plugins', false, true],
    ['apt', 'two plugins, turned', true, true],
    ['brew', 'two plugins', false, true],
    ['brew', 'two plugins, turned', true, true],
] as const;

afterEach(settled);

describe('alongside', () => {
    // invariant: a copy Spwn's own command replaced is still Spwn's, whichever of its packages the command named.
    test.each(cases)(
        '%s: what an update moves with its package stays Spwn’s (%s)',
        async (by, _how, turned, apart) => {
            // Given - two packages Spwn installed, one of which needs the other at its own version, both behind
            const asked = plugins(by, turned, apart);
            const { dev, released, there } = paired(by, asked);
            const [installed] = await dev.command(...installing(...asked.keys()));
            await released();

            // When - they are updated twice, then removed
            const [exit, first] = await dev.command(...updating());
            const [again, second] = await dev.command(...updating());
            const order = turned ? [two, one] : [one, two];
            const gone = asked.size > 1 ? order : [one];
            const removals = [];
            for (const plugin of gone) {
                removals.push(await dev.command(...removal(plugin)));
            }

            // Then - nothing is ever said to be somebody else's, and Spwn takes both back
            const taken = removals.map(([code, said]) => [code, strict(said, changed).notices]);
            expect([installed, exit, again]).toStrictEqual([0, 0, 0]);
            expect([first, second].map((said) => strict(said, changed).notices)).toStrictEqual([
                undefined,
                undefined,
            ]);
            expect(taken).toStrictEqual(gone.map(() => [0, undefined]));
            expect(there()).toStrictEqual([]);
        },
    );

    // invariant: what a person put in stays theirs even when Spwn's command replaces it, and the plan says it first.
    test.each(['apt', 'brew'] as const)(
        '%s: a copy of the owner another package needs is named before the yes, and never taken',
        async (by) => {
            // Given - the needed package was installed again by hand
            const [, needed] = names[by];
            const { again, dev, released, there } = paired(by, plugins(by, false, true));
            await dev.command(...installing(one, two));
            await released();
            again(needed);

            // When - the file's update is planned, carried, then all is removed
            const key = (dev.part.keys ?? []).find((each) => each.name === 'plugins');
            const yes = given(background());
            const plan = key === undefined ? undefined : await updatesOf(key)?.(yes, dev);
            const carried = await plan?.carry?.(
                yes,
                async (ran, step) => await dev.run(ran, ...step.run()),
            );
            const [removed] = await dev.command(...removal(one));
            const [last] = await dev.command(...removal(two));

            // Then - the plan names it with both versions, and it is still there at the end
            const [from, to] = by === 'apt' ? ['1.0', '1.1'] : ['0.9', '1.0'];
            const manager = by === 'apt' ? 'apt' : 'Homebrew';
            expect(plan?.notices?.[0]).toBe(
                `${manager} can also replace ${needed} ${from} with ${to}: what this update brings needs it, and Spwn did not install it`,
            );
            expect([carried?.[1], removed, last]).toStrictEqual([undefined, 0, 0]);
            expect(there()).toStrictEqual([needed]);
        },
    );

    // invariant: an advice names all it takes away.
    test.each([
        ['apt', 'run `sudo apt-get remove tool-data tool`, which also removes tool, then apply'],
        ['brew', 'run `brew uninstall oniguruma jq`, which also removes jq, then apply'],
    ] as const)(
        '%s: the advice to remove a needed copy says what goes with it',
        async (by, says) => {
            // Given - the needed package was installed again by hand, and nothing is behind
            const { again, dev } = paired(by, plugins(by, false, true));
            await dev.command(...installing(one, two));
            again(names[by][1]);

            // When - its plugin is updated
            const [exit, output] = await dev.command(...updating(two));

            // Then - the command holds both names, and the sentence says why
            const [notice] = strict(output, changed).notices ?? [];
            expect(exit).toBe(0);
            expect(notice).toContain(`left ${names[by][1]}, the installed copy changed`);
            expect(notice).toContain(says);
        },
    );

    test('an advice whose manager does not answer names no command', async () => {
        // Given - a copy the owner put in, on a machine whose apt simulates nothing
        const { again, dev } = paired('apt', plugins('apt', false, true));
        await dev.command(...installing(one, two));
        again('tool-data');
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                args.includes('remove') ? { exit: 100, output: '' } : await run(...args),
        });

        // When - its plugin is updated
        const [exit, output] = await dev.command(...updating(two));

        // Then - it is left, and no removal is advised
        const [notice] = strict(output, changed).notices ?? [];
        expect([exit, notice?.includes('apt-get remove')]).toStrictEqual([0, false]);
        expect(notice).toContain('Spwn could not read what else goes with tool-data');
    });

    // invariant: a reason is never said of a copy it is not true of.
    test('a copy that changed and one whose receipt cannot be read are two sentences', async () => {
        // Given - one installed again by hand, and one whose receipt cannot be read
        const { again, dev } = paired('apt', plugins('apt', false, true));
        await dev.command(...installing(one, two));
        again('tool');
        const receipt = dev.held.receipt.bind(dev.held);
        dev.held.receipt = (argv) =>
            argv[1] === '-ec' && argv.at(-1) === 'tool-data'
                ? { exit: 1, output: '' }
                : receipt(argv);

        // When - both are updated
        const [, output] = await dev.command(...updating());

        // Then - each has its own words, and only the changed one an advice to remove it
        const { notices = [] } = strict(output, changed);
        expect(notices).toHaveLength(2);
        expect(notices[0]).toContain('left tool, the installed copy changed');
        expect(notices[1]).toBe(
            `${two}: left tool-data, the installed copy is missing or its receipt is unreadable. An apply brings back what is missing`,
        );
    });
});
