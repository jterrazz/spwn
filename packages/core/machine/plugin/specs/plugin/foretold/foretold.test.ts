import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { strict } from '../../../../../extension/strict.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import {
    digestOf,
    installing,
    planning,
    removal,
    updating,
} from '../../../__tests__/plugin/asked.ts';
import { recordOf } from '../../../__tests__/plugin/bench.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const context = background();

const files = new Map([
    [
        '@team/rises',
        "kind: plugin\nsummary: 'One.'\napp: { install: { script: [{ run: echo su, installed-if: { path: '~/.rises' } }] } }\n",
    ],
    ['@team/tool', "kind: plugin\nsummary: 'One.'\napp: { install: { apt: [tool, tool-data] } }\n"],
    [
        '@team/set-up',
        "kind: plugin\nsummary: 'One.'\nrequires: ['@team/tool']\napp: { install: { script: [{ run: set-up, installed-if: { path: '~/.set-up' } }] } }\n",
    ],
]);

const foretold = wire.document('', {
    seen: wire.sometimes(wire.text()),
    steps: wire.list(wire.text()),
    writes: wire.list(wire.text()),
});

// value: the steps an act says it ran, in the words its plan says them.
function said(answered: string): readonly string[] {
    return strict(answered, changed).steps.map(
        ({ does, plugin, root, unknown }) =>
            `${plugin}: ${does}${root === true ? ', as root' : ''}${unknown === undefined ? '' : ` (${unknown})`}`,
    );
}

function machine() {
    const dev = inWorld('linux', { beside: files, store: false });
    dev.scripts.set('set-up', () => ({ exit: 0, output: '' }));
    return dev;
}

// value: a machine whose apt would replace a package a person installed, whatever it is asked to bring.
function moving() {
    const dev = machine();
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) =>
            /^apt-get .*--print-uris install /u.test(wordsOf(args).join(' '))
                ? {
                      exit: 0,
                      output: 'The following packages will be upgraded:\n   libtool (1.0 => 2.0)\n',
                  }
                : await run(...args),
    });
    return dev;
}

// value: the words of a command asked for its plan: its own, with no word given.
function planOf(words: readonly string[]): readonly string[] {
    return [...words.slice(0, words.indexOf('--confirm')), '--plan'];
}

// value: a command that installs, updates or removes a package, or runs a script: neither the simulation of one, the
// lists read in a folder of the plan's own, nor the look for what a script leaves.
function changes(line: string): boolean {
    return (
        /apt-get (?:-y )?(?:install|remove|update)|(?<!\.)set-up$/u.test(line) &&
        !/ -s |Dir::/u.test(line)
    );
}

// invariant: the plan of an act on the plugins says the very steps the act then runs, in their order, and runs none:
// nothing changes on the machine, no root is asked and no record is written.
describe('foretold', () => {
    afterEach(settled);

    test('an install says the steps it then runs, what it requires first', async () => {
        // Given - a machine that holds neither plugin
        const dev = machine();

        // When - the install is asked for its plan, then runs
        const plan = await dev.command(...planOf(installing('@team/set-up')));
        const [before, record] = [[...dev.ran], await recordOf(dev.shelf, context, '@team/tool')];
        const done = await dev.command(...installing('@team/set-up'));

        // Then - the same steps, and none ran for the plan
        expect([plan[0], plan[2], done[0]]).toStrictEqual([0, '', 0]);
        expect(before.filter(changes)).toStrictEqual([]);
        expect(record).toBeUndefined();
        const { steps, writes } = strict(plan[1], foretold);
        expect(steps).toStrictEqual(said(done[1]));
        expect([steps.length > 2, writes.includes('~/.cache/spwn-next/apt')]).toStrictEqual([
            true,
            true,
        ]);
    });

    test.each([
        { act: 'an update', words: updating('@team/tool') },
        { act: 'a removal', words: removal('@team/set-up', '@team/tool') },
    ])('$act says the steps it then runs', async ({ words }) => {
        // Given - a machine that holds both, and an archive that moved
        const dev = machine();
        await dev.command(...installing('@team/set-up'));
        dev.archive.set('tool', '2.0');
        const ran = dev.ran.length;
        const records = JSON.stringify(await dev.shelf.all(context));

        // When - the act is asked for its plan, then runs
        const plan = await dev.command(...planOf(words));
        const asked = dev.ran.slice(ran);
        const kept = JSON.stringify(await dev.shelf.all(context));
        const done = await dev.command(...words);

        // Then - the same steps, then what it says beside them, and none ran for the plan
        expect([plan[0], plan[2], done[0], done[2]]).toStrictEqual([0, '', 0, '']);
        expect(asked.filter(changes)).toStrictEqual([]);
        expect(dev.ran.slice(ran + asked.length).filter(changes)).not.toStrictEqual([]);
        expect(kept).toBe(records);
        const beside = strict(done[1], changed).notices ?? [];
        expect(strict(plan[1], foretold).steps).toStrictEqual([...said(done[1]), ...beside]);
    });

    test('an update that leaves a manager taken off by hand says so in its plan, as once done', async () => {
        // Given - a machine whose uv was brought by Spwn, then taken off it by hand
        const follows = following({ plugins: JSON.stringify(['@spwn/uv']) });
        const dev = inWorld('linux', { beside: new Map(), store: true }, new Map(), follows);
        const [installed] = await dev.command(...installing('@spwn/uv'));
        dev.held.delete('uv');

        // When - the update is asked for its plan, then runs
        const plan = await dev.command(...planOf(updating('@spwn/uv')));
        const done = await dev.command(...updating('@spwn/uv'));

        // Then - both say the manager is left, and nothing else
        const { notices = [] } = strict(done[1], changed);
        expect([installed, plan[0], done[0], notices.length]).toStrictEqual([0, 0, 0, 1]);
        expect(strict(plan[1], foretold).steps).toStrictEqual(notices);
    });

    // invariant: what a person put there stays theirs even when a step replaces it, and the plan says it first.
    test.each([
        { act: 'install', words: installing('@team/tool') },
        { act: 'update', words: updating('@team/tool') },
    ])(
        'an $act names the copy of a person it replaces, in its plan, its answer and the journal',
        async ({ act, words }) => {
            // Given - a machine whose apt would replace a package Spwn did not install
            const dev = moving();
            if (act === 'update') {
                await dev.command(...installing('@team/tool'));
                dev.archive.set('tool', '2.0');
            }

            // When - the act is asked for its plan, then runs
            const plan = await dev.command(...planOf(words));
            const journaled = recording(context, `plugins.${act}`);
            dev.commandContext = journaled;
            const done = await dev.command(...words);

            // Then - each names the package once, with both versions
            const says = `apt can also replace libtool 1.0 with 2.0: what this ${act} brings needs it, and Spwn did not install it`;
            expect([plan[0], done[0]]).toStrictEqual([0, 0]);
            expect(strict(plan[1], foretold).steps.at(-1)).toBe(says);
            expect(strict(done[1], changed).notices).toStrictEqual([says]);
            expect(recordedOutput(journaled).split(says)).toHaveLength(2);
        },
    );

    test('a plan asked with the word of its install given still runs nothing', async () => {
        // Given - a machine that holds neither plugin
        const dev = machine();
        const words = installing('@team/set-up');

        // When - the plan is asked bare, then with the word the install waits for
        const bare = await dev.command(...planOf(words));
        const worded = await dev.command(...words, '--plan');
        const record = await recordOf(dev.shelf, context, '@team/tool');

        // Then - one plan for both, no step ran and no record was written
        expect([worded[0], worded[1]]).toStrictEqual([0, bare[1]]);
        expect(dev.ran.filter(changes)).toStrictEqual([]);
        expect(record).toBeUndefined();
    });

    test('a step of the user that reaches root by itself is refused by the plan as by the install', async () => {
        // Given - a plugin whose script names a program that becomes root
        const dev = machine();
        const words = installing('@team/rises');

        // When - its install is asked for its plan, then runs
        const plan = await dev.command(...planOf(words));
        const done = await dev.command(...words);

        // Then - both refuse in the same words, and nothing ran
        expect(plan).toStrictEqual(done);
        expect(plan[2]).toContain('plugins.escalates');
        expect(dev.ran.filter((line) => line.includes('echo su'))).toStrictEqual([]);
    });

    test('an install asked for its plan with a digest that is another plan refuses as the install does', async () => {
        // Given - the digest of a plan, and an archive that moved since
        const dev = machine();
        const digest = digestOf(await dev.command(...planning('@team/tool')));
        const words = [...installing('@team/tool'), '--seen', digest];
        const asked = [
            'plugins',
            'install',
            '--on',
            'dev',
            '@team/tool',
            '--seen',
            digest,
            '--plan',
        ];
        const same = await dev.command(...asked);
        dev.archive.set('tool', '2.0');

        // Then - the plan it names is answered, and another is refused by both
        expect(same[0]).toBe(0);
        const [plan, done] = [await dev.command(...asked), await dev.command(...words)];
        expect([plan[0], plan[2].split(':')[0]]).toStrictEqual([done[0], done[2].split(':')[0]]);
        expect(plan[2]).toContain('plugins.plan-changed');
    });
});
