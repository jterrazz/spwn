import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { updatesOf } from '../../../../../extension/filed.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../contract/documents.ts';
import { installing, removal, updating } from '../__setup__/asked.ts';
import { following, inWorld } from '../__setup__/store.ts';

const names = { apt: ['tool', 'tool-data'], brew: ['jq', 'oniguruma'] } as const;

type By = keyof typeof names;

// value: the versions of each package: the one there, and the one its manager now holds.
const versions = { apt: ['1.0', '1.1'], brew: ['0.9', '1.0'] } as const;

function manifestOf(by: By, asked: readonly string[]): string {
    const method = by === 'apt' ? `apt: [${asked.join(', ')}]` : `brew: ${asked.join(' ')}`;
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${method}\n`;
}

type Kept = Pick<Set<string>, 'add' | 'delete' | 'has'>;

// value: a package installed again: another copy, at the version the machine answers now.
function renewed(held: Kept, item: string): void {
    held.delete(item);
    held.add(item);
}

// value: a package a manager would move, then one it moved, in the words each prints.
function wouldMove(by: By, name: string): string {
    const [from, to] = versions[by];
    return by === 'apt'
        ? `Inst ${name} [${from}] (${to} repo [all])\n`
        : `${name} ${from} -> ${to}\n`;
}

function moved(by: By, name: string): string {
    const [from, to] = versions[by];
    return by === 'apt'
        ? `Unpacking ${name} (${to}) over (${from}) ...\n`
        : `🍺  /opt/homebrew/Cellar/${name}/${to}: 1 file\n`;
}

// value: a removal, and what each manager says of one: the first package goes with the second it needs.
function removedBy(by: By, held: Kept, line: string): Ran | undefined {
    const [first, second] = names[by];
    const kind = by === 'apt' ? 'apt' : 'formula';
    const words = line.split(' ');
    const needed = words.includes(second) && held.has(`${kind}:${first}`);
    if (line.startsWith('brew uses --installed ')) {
        return { exit: 0, output: needed ? `${first}\n` : '' };
    }
    if (!/^apt-get (?:-s )?remove |brew uninstall /u.test(line)) {
        return undefined;
    }
    const gone = names[by].filter((name) => words.includes(name) || (needed && name === first));
    if (!line.startsWith('apt-get -s ')) {
        for (const name of gone) {
            held.delete(`${kind}:${name}`);
        }
    }
    return { exit: 0, output: gone.map((name) => `Remv ${name} [${versions[by][1]}]\n`).join('') };
}

// value: what the manager answers of a removal or an upgrade, dry or not; none for any other command.
function answering(by: By, held: Kept, behind: Set<string>) {
    const kind = by === 'apt' ? 'apt' : 'formula';
    return (line: string): Ran | undefined => {
        const removed = removedBy(by, held, line);
        if (removed !== undefined || !/apt-get .*--only-upgrade|brew upgrade/u.test(line)) {
            return removed;
        }
        const words = new Set(line.split(/[ =]/u));
        const moving = names[by].some((name) => behind.has(name) && words.has(name))
            ? [...behind]
            : [];
        if (/apt-get .*-s install|--dry-run/u.test(line)) {
            return { exit: 0, output: moving.map((name) => wouldMove(by, name)).join('') };
        }
        for (const name of moving) {
            behind.delete(name);
            renewed(held, `${kind}:${name}`);
        }
        return { exit: 0, output: moving.map((name) => moved(by, name)).join('') };
    };
}

// value: a machine whose manager moves two packages together, the first of which needs the second at its own version,
// as apt 2.8 and Homebrew 7.0.22 did on a bench: each says so in a dry run, and says each package it brought.
function paired(by: By, asked: ReadonlyMap<string, readonly string[]>) {
    const beside = new Map(
        [...asked].map(([plugin, packages]) => [plugin, manifestOf(by, packages)]),
    );
    const followed = following({ plugins: JSON.stringify([...asked.keys()]) });
    const system = by === 'apt' ? 'linux' : 'bare macos';
    const dev = inWorld(system, { beside, store: false }, new Map(), followed);
    const [from, to] = versions[by];
    const behind = new Set<string>();
    const kind = by === 'apt' ? 'apt' : 'formula';
    const again = (name: string) => {
        renewed(dev.held, `${kind}:${name}`);
    };
    const answer = answering(by, dev.held, behind);
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const ran = answer(wordsOf(args).join(' '));
            if (ran === undefined) {
                return await run(...args);
            }
            dev.ran.push(wordsOf(args).join(' '));
            return ran;
        },
    });
    if (by === 'brew') {
        dev.held.add('brew');
    }
    return {
        dev,
        // value: its manager now holds both packages at a newer version.
        released: async () => {
            for (const name of names[by]) {
                behind.add(name);
                dev.archive.set(name, to);
            }
            for (const [key, row] of await dev.shelf.rows(background())) {
                dev.shelf.lay(key, row.replaceAll(/"version":"[^"]*"/gu, `"version":"${from}"`));
            }
            dev.ran.splice(0);
        },
        again,
        there: () => names[by].filter((name) => dev.held.has(`${kind}:${name}`)),
    };
}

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
        const asked = dev.ran.filter((line) => line.startsWith('apt-get -s install'));
        expect([exit, asked]).toStrictEqual([
            0,
            ['apt-get -s install --no-remove a=1.0 b=1.0 c=1.0 d=1.0'],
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
                if (!line.startsWith('apt-get -s install')) {
                    return await run(...args);
                }
                asked.push(line);
                return { exit: 0, output: line.includes('a=1.0 b=1.0') ? 'Remv held [1.0]\n' : '' };
            },
        });

        // When - the plugin of both is installed
        const [exit] = await dev.command(...installing(two));

        // Then - the joint question once, then one for each
        expect([exit, asked]).toStrictEqual([
            0,
            [
                'apt-get -s install --no-remove a=1.0 b=1.0',
                'apt-get -s install --no-remove a=1.0',
                'apt-get -s install --no-remove b=1.0',
            ],
        ]);
    });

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
