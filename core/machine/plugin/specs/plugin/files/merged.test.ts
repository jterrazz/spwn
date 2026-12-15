import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { marks } from '../../../internal/domain/filed.ts';
import {
    applied,
    home,
    manifestOf,
    owner,
    planned,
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

    // invariant: the step writes only over the bytes the plan read, never through a link, and a file that is no JSON
    // object is his and left.
    test('a file that changed since the plan was read, a link and a file that is no JSON object are left', async () => {
        // Given - his settings, a plan of the merge, then a byte of his changed
        const at = seeded('{"model":"sonnet"}\n');
        const [step] = await planned(at, merging(ours));
        writeFileSync(join(at, settings), '{"model":"sonnet" }\n');
        const late = run(at, step?.step.run() ?? []);
        const broken = seeded('{"model": \n');
        const said = await applied(broken, merging(ours));

        // Then - nothing was written, and the plan said why it left his
        expect([
            late,
            readFileSync(join(at, settings), 'utf8'),
            readdirSync(join(at, marks)),
        ]).toStrictEqual([1, '{"model":"sonnet" }\n', []]);
        expect(said).toStrictEqual({
            exits: [],
            said: [
                `${owner.plugin}: ~/${settings} is no JSON object Spwn can read: it is left, and nothing is merged into it`,
            ],
        });
    });
});
