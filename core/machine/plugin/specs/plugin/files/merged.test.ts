import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { marks } from '../../../internal/domain/filed.ts';
import {
    applied,
    home,
    manifestOf,
    owner,
    planned,
    plannedTogether,
    plugin,
    removed,
    roots,
    run,
} from './__setup__/home.ts';

const settings = '.claude/settings.json';

const ours = {
    hooks: {
        PreToolUse: [{ hooks: [{ command: 'rtk hook claude', type: 'command' }], matcher: 'Bash' }],
    },
    model: 'opus',
};

const his = {
    hooks: {
        PreToolUse: [{ hooks: [{ command: 'his-guard', type: 'command' }], matcher: 'Edit' }],
        Stop: [{ hooks: [{ command: 'his-bell', type: 'command' }] }],
    },
    model: 'sonnet',
    permissions: { allow: ['Bash(ls:*)'] },
};

function merging(fragment: unknown): ReturnType<typeof manifestOf> {
    return manifestOf(
        [{ from: 'files/settings.json', 'merge-into': '~/.claude/settings.json' }],
        [`${JSON.stringify(fragment, undefined, 4)}\n`],
    );
}

function seeded(text: string): string {
    const at = home();
    mkdirSync(join(at, '.claude'));
    writeFileSync(join(at, settings), text);
    return at;
}

function read(at: string): unknown {
    return JSON.parse(readFileSync(join(at, settings), 'utf8'));
}

// value: each mark of a merge on the home, by the plugin it names: the entries it says Spwn added.
function addedBy(at: string): Readonly<Record<string, unknown>> {
    return Object.fromEntries(
        readdirSync(join(at, marks)).map((one): [string, unknown] => {
            const [line = '', listed = ''] = readFileSync(join(at, marks, one), 'utf8').split('\n');
            const entries: unknown = JSON.parse(listed);
            return [line.split(' ')[0] ?? '', entries];
        }),
    );
}

function markOf(at: string): readonly string[] {
    const [one = ''] = readdirSync(join(at, marks));
    return readFileSync(join(at, marks, one), 'utf8').split('\n');
}

describe('merged', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: objects merge by key, his keys win and are never rewritten; arrays are a union, his entries first in his
    // order, ours appended once; the mark says exactly the entries Spwn added (the orchestrator's ruling of L4b).
    test("a JSON file is merged into his by entries: his keys win, his array entries stay first, and the mark says only Spwn's", async () => {
        // Given - his settings, with a hook of his under the same array, his own model, and keys of his alone
        const at = seeded(`${JSON.stringify(his, undefined, 2)}\n`);

        // When - merged, then planned again
        const first = await applied(at, merging(ours));
        const again = await planned(at, merging(ours));

        // Then - his entry first, ours appended, his model kept, every other key of his kept, and nothing more to do
        expect([first, again]).toStrictEqual([{ exits: [0], said: [] }, []]);
        expect(read(at)).toStrictEqual({
            hooks: {
                PreToolUse: [...his.hooks.PreToolUse, ...ours.hooks.PreToolUse],
                Stop: his.hooks.Stop,
            },
            model: 'sonnet',
            permissions: { allow: ['Bash(ls:*)'] },
        });
        const [line = '', listed = ''] = markOf(at);
        expect([line.split(' ').slice(3).join(' '), JSON.parse(listed)]).toStrictEqual([
            `merge ${settings}`,
            [{ item: ours.hooks.PreToolUse[0], path: ['hooks', 'PreToolUse'] }],
        ]);
    });

    // invariant: what Spwn added and the plugin no longer gives is taken out, as far as it is as Spwn added it, and a
    // taking back removes only the entries the mark names, every value of his kept.
    test('a changed file takes out what it no longer gives, and a taking back leaves exactly his', async () => {
        // Given - his settings, merged with our hook and a key he lacks
        const at = seeded(`${JSON.stringify(his)}\n`);
        await applied(at, merging({ ...ours, theme: 'dark' }));

        // When - our file changes its hook and drops its key, then the plugin is taken back
        const changed = await planned(
            at,
            merging({ hooks: { PreToolUse: [{ matcher: 'Read' }] } }),
            {
                plugin,
                sum: `sha256:${'e'.repeat(64)}`,
            },
        );
        const exits = changed.map((one) => run(at, one.step.run()));
        const middle = read(at);
        const taken = await removed(at);

        // Then - the change is marked as one of what Spwn placed, shows what goes and what comes, and the end is his file
        expect([changed.map((one) => one.changed !== undefined), exits]).toStrictEqual([
            [true],
            [0],
        ]);
        expect(changed[0]?.step.does().split('\n')).toStrictEqual([
            `${plugin}: merge into ~/${settings}, every key and entry of the owner's kept:`,
            `- hooks.PreToolUse[] ${JSON.stringify(ours.hooks.PreToolUse[0])}`,
            '- theme "dark"',
            '+ hooks.PreToolUse[] {"matcher":"Read"}',
        ]);
        expect(middle).toStrictEqual({
            ...his,
            hooks: { ...his.hooks, PreToolUse: [...his.hooks.PreToolUse, { matcher: 'Read' }] },
        });
        expect([taken, read(at), readdirSync(join(at, marks))]).toStrictEqual([[0], his, []]);
    });

    // invariant: an entry Spwn added that he took out since is his choice and never added back, and one he edited is
    // his and stays at the taking back.
    test('an entry he took out is not added back, and one he edited stays when the plugin is taken back', async () => {
        // Given - a home with no settings, merged with our hook and a key
        const at = home();
        const first = await applied(at, merging(ours));

        // When - he takes our hook out and changes our key, plans again, then the plugin is taken back
        writeFileSync(
            join(at, settings),
            JSON.stringify({ hooks: { PreToolUse: [] }, model: 'haiku' }),
        );
        const again = await planned(at, merging(ours));
        const taken = await removed(at);

        // Then - the first merge made the file, nothing is added back, and his edit stays
        expect([first, again, taken, read(at)]).toStrictEqual([
            { exits: [0], said: [] },
            [],
            [0],
            { hooks: { PreToolUse: [] }, model: 'haiku' },
        ]);
    });

    // invariant: the step writes only where its own entries are as the plan read them, never through a link, and a
    // file that is no JSON object is his and left.
    test('a file that changed since the plan was read, a link and a file that is no JSON object are left', async () => {
        // Given - his settings, a plan of the merge, then a key the plan read absent given by him
        const at = seeded('{"model":"sonnet"}\n');
        const [step] = await planned(at, merging(ours));
        writeFileSync(join(at, settings), '{"model":"sonnet","hooks":{}}\n');
        const late = run(at, step?.step.run() ?? []);
        const broken = seeded('{"model": \n');
        const said = await applied(broken, merging(ours));

        // Then - nothing was written, and the plan said why it left his
        expect([
            late,
            readFileSync(join(at, settings), 'utf8'),
            readdirSync(join(at, marks)),
        ]).toStrictEqual([1, '{"model":"sonnet","hooks":{}}\n', []]);
        expect(said).toStrictEqual({
            exits: [],
            said: [
                `${owner.plugin}: ~/${settings} is no JSON object Spwn can read: it is left, and nothing is merged into it`,
            ],
        });
    });

    // invariant: an entry a step takes out is taken out only while it is still as Spwn added it when the step runs: one
    // he edited between the plan and the step stops it with nothing written.
    test('an entry he edits between the plan and its step stops the step', async () => {
        // Given - his settings merged with a key he lacked, a plan that takes it out, then his edit of it
        const at = seeded('{"model":"sonnet"}\n');
        await applied(at, merging({ theme: 'dark' }));
        const [step] = await planned(at, merging({}), {
            plugin,
            sum: `sha256:${'e'.repeat(64)}`,
        });
        writeFileSync(join(at, settings), '{"model":"sonnet","theme":"light"}\n');

        // When - the step runs
        const late = run(at, step?.step.run() ?? []);

        // Then - it stops, and his edit stays
        expect([late, read(at)]).toStrictEqual([1, { model: 'sonnet', theme: 'light' }]);
    });

    // invariant: several plugins of one plan merge into one file each in turn, each step held to its own entries, so
    // one apply runs through; each mark says only its plugin's entries, and taking either back leaves the other's and his.
    test('two plugins merge into one file in one plan: one apply, a mark each, and either taken back leaves the other', async () => {
        // Given - a second plugin that gives a hook of its own, a key he lacks, and a key a first plugin adds too
        const second = { plugin: '@fleet/agent-hooks', sum: `sha256:${'c'.repeat(64)}` };
        const theirs = {
            hooks: { PreToolUse: [{ matcher: 'Read' }], Stop: [{ hooks: [{ command: 'bell' }] }] },
            theme: 'dark',
        };
        const both = [
            [owner, merging(ours)],
            [second, merging(theirs)],
        ] as const;
        const ends: unknown[] = [];

        for (const first of [owner.plugin, second.plugin]) {
            // When - both are merged in one plan, planned again, then one taken back, then the other
            const at = seeded(`${JSON.stringify(his)}\n`);
            const plan = await plannedTogether(at, both);
            const exits = plan.map((one) => run(at, one.step.run()));
            const named = addedBy(at);
            const again = await plannedTogether(at, both);
            const taken = await removed(at, first);
            const middle = read(at);
            const rest = await removed(at, first === owner.plugin ? second.plugin : owner.plugin);
            ends.push({ again, end: read(at), exits, marked: named, middle, rest, taken });
        }

        // Then - each mark names its plugin's entries alone, and each taking back leaves the other's and his
        const hooks = {
            PreToolUse: [...his.hooks.PreToolUse, ...ours.hooks.PreToolUse, { matcher: 'Read' }],
            Stop: [...his.hooks.Stop, ...theirs.hooks.Stop],
        };
        const marked = {
            [owner.plugin]: [{ item: ours.hooks.PreToolUse[0], path: ['hooks', 'PreToolUse'] }],
            [second.plugin]: [
                { item: { matcher: 'Read' }, path: ['hooks', 'PreToolUse'] },
                { item: theirs.hooks.Stop[0], path: ['hooks', 'Stop'] },
                { path: ['theme'], value: 'dark' },
            ],
        };
        expect(ends).toStrictEqual([
            {
                again: [],
                end: his,
                exits: [0, 0],
                marked,
                middle: {
                    ...his,
                    hooks: {
                        PreToolUse: [...his.hooks.PreToolUse, { matcher: 'Read' }],
                        Stop: hooks.Stop,
                    },
                    theme: 'dark',
                },
                rest: [0],
                taken: [0],
            },
            {
                again: [],
                end: his,
                exits: [0, 0],
                marked,
                middle: {
                    ...his,
                    hooks: {
                        PreToolUse: [...his.hooks.PreToolUse, ...ours.hooks.PreToolUse],
                        Stop: his.hooks.Stop,
                    },
                },
                rest: [0],
                taken: [0],
            },
        ]);
    });

    // invariant: a key two plugins of one plan add to a file that lacks it is added by the first, whole; the second
    // appends to what the first added, and its mark names that entry alone.
    test('two plugins of one plan that each add a key his file lacks merge in turn', async () => {
        // Given - a home with no settings, and two plugins that each give a hook under keys it lacks
        const second = { plugin: '@fleet/agent-hooks', sum: `sha256:${'c'.repeat(64)}` };
        const at = home();

        // When - both are merged in one plan, then the second taken back, then the first
        const plan = await plannedTogether(at, [
            [owner, merging({ hooks: { PreToolUse: [{ matcher: 'Bash' }] } })],
            [second, merging({ hooks: { PreToolUse: [{ matcher: 'Read' }] } })],
        ]);
        const exits = plan.map((one) => run(at, one.step.run()));
        const merged = read(at);
        const marked = addedBy(at);
        const taken = [...(await removed(at, second.plugin)), ...(await removed(at))];

        // Then - one apply, each mark its own, and the file empty of Spwn's entries at the end
        expect([exits, merged, marked, taken, read(at)]).toStrictEqual([
            [0, 0],
            { hooks: { PreToolUse: [{ matcher: 'Bash' }, { matcher: 'Read' }] } },
            {
                [owner.plugin]: [{ path: ['hooks'], value: { PreToolUse: [{ matcher: 'Bash' }] } }],
                [second.plugin]: [{ item: { matcher: 'Read' }, path: ['hooks', 'PreToolUse'] }],
            },
            [0, 0],
            {},
        ]);
    });
});
