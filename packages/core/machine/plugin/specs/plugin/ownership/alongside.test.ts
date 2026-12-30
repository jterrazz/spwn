import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { foretold, installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import {
    manifestOf,
    names,
    one,
    paired,
    plugins,
    two,
} from '../../../__tests__/plugin/ownership/paired.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';
import { updateOf } from '../../../internal/application/seen.ts';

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

    // invariant: a dry run costs seconds, and a run of installs reads one archive: it is asked once, however many packages.
    test('an install of many packages asks its manager once what they would replace', async () => {
        // Given - a package Spwn holds, and a plugin of four others
        const beside = new Map([
            [one, manifestOf('apt', ['held'])],
            [two, manifestOf('apt', ['a', 'b', 'c', 'd'])],
        ]);
        const dev = inWorld('linux', { beside, store: false }, new Map());
        await dev.command(...installing(one));
        dev.ran.splice(0);

        // When - the plugin is installed
        const [exit] = await dev.command(...installing(two));

        // Then - each package came by its own command, after one question for them all
        const asked = dev.ran.filter((line) => line.startsWith('apt-get -V --print-uris install'));
        expect([exit, asked]).toStrictEqual([
            0,
            ['apt-get -V --print-uris install --no-remove a=1.0 b=1.0 c=1.0 d=1.0'],
        ]);
    });

    // invariant: an answer for many packages that would remove one is no answer: each is then asked alone.
    test('a joint answer that removes a package is not read, and each package is asked alone', async () => {
        // Given - a package Spwn holds, and an apt whose joint simulation removes it and still ends well
        const beside = new Map([
            [one, manifestOf('apt', ['held'])],
            [two, manifestOf('apt', ['a', 'b'])],
        ]);
        const dev = inWorld('linux', { beside, store: false }, new Map());
        await dev.command(...installing(one));
        const asked: string[] = [];
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const line = wordsOf(args).join(' ');
                if (!line.startsWith('apt-get -V --print-uris install')) {
                    return await run(...args);
                }
                asked.push(line);
                return {
                    exit: 0,
                    output: line.includes('a=1.0 b=1.0')
                        ? 'The following packages will be REMOVED:\n   held (1.0)\n'
                        : '',
                };
            },
        });

        // When - the plugin of both is installed
        const [exit] = await dev.command(...installing(two));

        // Then - the joint question once, then one for each
        expect([exit, asked]).toStrictEqual([
            0,
            [
                'apt-get -V --print-uris install --no-remove a=1.0 b=1.0',
                'apt-get -V --print-uris install --no-remove a=1.0',
                'apt-get -V --print-uris install --no-remove b=1.0',
            ],
        ]);
    });

    // invariant: what an update moves beside is part of what was approved, though no step of its own says it.
    test('two updates of the same steps that move others beside do not share a mark', () => {
        // Given - the same steps, saying two things beside them
        const machine = { mark: () => '', name: () => 'dev' };
        const mark = (says: readonly string[]) => updateOf(machine, { acts: [], here: [], says });

        // Then - each has its own mark, and the same words have the same
        expect(mark(['apt also moves b'])).not.toBe(mark(['apt also moves c']));
        expect(mark(['apt also moves b'])).toBe(mark(['apt also moves b']));
    });

    test('the review mark follows the extra package named by the manager', async () => {
        // Given - apt would update both tool and its data when the owner asks for tool alone
        const { dev, released, withdraw } = paired('apt', plugins('apt', false, true), [one]);
        await dev.command(...installing(one, two));
        await released();
        const ask = ['plugins', 'update', one, '--on', 'dev', '--plan'];
        const steps = [
            "@fleet/one: refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest, as root",
            '@fleet/one: update tool (1.1) with apt for @fleet/one, as root',
        ];
        const writes = [
            '/var/lib/apt/lists',
            '/usr',
            '/etc',
            '/var/lib/dpkg',
            '~/.cache/spwn-next/apt',
        ];

        // When - the same request loses its companion update and later gets it back
        const first = await dev.command(...ask);
        withdraw('tool-data');
        const alone = await dev.command(...ask);
        await released();
        const again = await dev.command(...ask);

        // Then - only the side effect and review mark change, and the original plan is reproducible
        const { seen: review, ...together } = strict(first[1], foretold);
        const { seen: revised, ...single } = strict(alone[1], foretold);
        expect([first[0], first[2], alone[0], alone[2]]).toStrictEqual([0, '', 0, '']);
        expect({ together, single }).toStrictEqual({
            together: {
                steps: [
                    ...steps,
                    'apt also moves tool-data 1.0 to 1.1, installed by Spwn: what this update brings needs it',
                ],
                writes,
            },
            single: { steps, writes },
        });
        const invalid = [review, revised].filter(
            (mark) => mark === undefined || !/^[a-f0-9]{16}$/u.test(mark),
        );
        expect(invalid).toStrictEqual([]);
        expect(revised).not.toBe(review);
        expect(again).toStrictEqual(first);
    });

    // invariant: a manager that cannot move one app alone says, before the yes, which of Spwn's others go with it.
    test.each(['apt', 'brew'] as const)(
        '%s: the plan of an update of one app names the other of Spwn it moves, the night says nothing',
        async (by) => {
            // Given - two plugins Spwn installed, one of which needs the other at its own version, both behind, and a
            // Given - file that names the one alone
            const { dev, released } = paired(by, plugins(by, false, true), [one]);
            await dev.command(...installing(one, two));
            await released();

            // When - the update of one is asked for its plan, then that of both, then the one of the file
            const [, alone] = await dev.command('plugins', 'update', one, '--on', 'dev', '--plan');
            const [, both] = await dev.command('plugins', 'update', '--on', 'dev', '--plan');
            const key = (dev.part.keys ?? []).find((each) => each.name === 'plugins');
            const night = key && (await updatesOf(key)?.(given(background()), dev));

            // Then - the one asked alone names the other, with both its versions
            const [manager, moves] =
                by === 'apt' ? ['apt', '1.0 to 1.1'] : ['Homebrew', '0.9 to 1.0'];
            const says = `${manager} also moves ${names[by][1]} ${moves}, installed by Spwn: what this update brings needs it`;
            expect(alone).toContain(says);
            expect(both).not.toContain('also moves');
            expect(night?.steps).toHaveLength(by === 'apt' ? 2 : 1);
            expect(night?.notices).toBeUndefined();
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

    test.each(['apt', 'brew'] as const)(
        '%s: an advice whose manager does not answer names no command',
        async (by) => {
            // Given - a copy the owner put in, on a machine whose manager says nothing of a removal
            const [, needed] = names[by];
            const { again, dev } = paired(by, plugins(by, false, true));
            await dev.command(...installing(one, two));
            again(needed);
            const { run } = dev;
            Object.defineProperty(dev, 'run', {
                value: async (...args: Parameters<typeof run>) =>
                    args.includes('remove') || args.includes('uses')
                        ? { exit: 100, output: '' }
                        : await run(...args),
            });

            // When - its plugin is updated
            const [exit, output] = await dev.command(...updating(two));

            // Then - it is left, and no removal is advised
            const [notice] = strict(output, changed).notices ?? [];
            expect([exit, /apt-get remove|brew uninstall/u.test(notice ?? '')]).toStrictEqual([
                0,
                false,
            ]);
            expect(notice).toContain(`Spwn could not read what else goes with ${needed}`);
        },
    );

    // invariant: a copy that moved under a command that does not say it brought it is somebody else's.
    test('a copy that moved while the manager said nothing of it is not Spwn’s', async () => {
        // Given - a manager whose dry run names both packages, and whose command says it brought one
        const { dev, released } = paired('apt', plugins('apt', false, true));
        await dev.command(...installing(one, two));
        await released();
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const ran = await run(...args);
                const output = ran.output.replaceAll(/^Unpacking tool-data .*\n/gmu, '');
                return { ...ran, output };
            },
        });

        // When - the first is updated, then the second
        const [exit] = await dev.command(...updating(one));
        const [again, output] = await dev.command(...updating(two));

        // Then - the second is left as a copy that changed
        const [notice] = strict(output, changed).notices ?? [];
        expect([exit, again]).toStrictEqual([0, 0]);
        expect(notice).toContain('left tool-data, the installed copy changed');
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
            `${two}: left tool-data, the installed copy is missing or its receipt is unreadable. If it is missing, an apply brings it back`,
        );
    });
});
