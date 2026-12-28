import { settled } from '@spwn/test/double';
import { rmSync, writeFileSync } from 'node:fs';

import { back, bare, codexs, lair, shared } from '../../../__tests__/plugin/agents/older.ts';
import type { Lair } from '../../../__tests__/plugin/agents/older.ts';
import { roots } from '../../../__tests__/plugin/shell.ts';

// value: what a step prints, run by the real shell in a home.
function printed(home: string, run: readonly string[]): string {
    return Bun.spawnSync([...run], {
        env: { HOME: home, PATH: '/usr/bin:/bin' },
    }).stdout.toString();
}

// invariant: a skill given no more takes its older copy back by the same rule as a move: only as Spwn placed it.
// value: what the step that takes back the older of two copies prints, when the home changed after its plan.
async function toldAfter(change: (home: Lair) => void): Promise<string> {
    const home = lair();
    home.copy(shared);
    home.copy(codexs);
    const plan = await home.plan(['codex']);
    change(home);
    const [act] = plan.acts;
    return printed(home.at(''), act?.step.run() ?? []);
}

describe('gone', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // value: how the plugin gives the skill no more: its file drops it, or the plugin itself is taken back.
    const ways: readonly [string, (home: Lair) => ReturnType<Lair['removal']>][] = [
        ['its file drops the skill', async (home) => await home.plan(['codex'], undefined, bare)],
        ['the plugin is taken back', async (home) => await home.removal()],
    ];

    test.each(ways)(
        'a copy a person edited stays, and the plan says so, when %s',
        async (_what, plan) => {
            // Given - the two copies, the older one with a note of the person's
            const home = lair();
            home.copy(shared);
            home.copy(codexs);
            writeFileSync(home.at(`${codexs}/notes.md`), 'mine\n');

            // When - it is planned and its steps run
            const gone = await plan(home);
            const exits = gone.run();

            // Then - the new copy alone goes, and one line says where the other is
            expect([exits, gone.says]).toStrictEqual([
                [0],
                [
                    `@fleet/lore: ~/${codexs} stays, since it changed or Spwn cannot tell that it did not: codex still reads the skill lore there; remove that folder yourself if you no longer want it`,
                ],
            ]);
            expect([home.stands(shared), home.text(`${codexs}/notes.md`)]).toStrictEqual([
                false,
                'mine\n',
            ]);
        },
    );

    test.each(ways)(
        'a copy as Spwn placed it goes before the new one when %s',
        async (_what, plan) => {
            // Given - the two copies, alike
            const home = lair();
            home.copy(shared);
            home.copy(codexs);

            // When - it is planned and its steps run
            const gone = await plan(home);
            const exits = gone.run();

            // Then - both go, the older one first
            expect([gone.does[0], gone.says, exits]).toStrictEqual([back('codex'), [], [0, 0]]);
            expect([shared, codexs].map(home.stands)).toStrictEqual([false, false]);
        },
    );

    test('a copy that is no longer alone, or no longer as placed, says which when its step runs', async () => {
        // Given - a plan of the older copy, read while it was as Spwn placed it (`toldAfter`)
        const at = `~/${codexs} stays`;

        // When - a file is written in it, or a link is made to it, before the step
        const edited = await toldAfter((home) => {
            writeFileSync(home.at(`${codexs}/notes.md`), 'mine\n');
        });
        const reached = await toldAfter((home) => {
            home.link(`../../${codexs}`, '.claude/skills/mine');
        });

        // Then - each says what is true of the copy, and nothing of when it came
        expect([edited, reached]).toStrictEqual([
            `${at}: it is not just what Spwn placed there, or Spwn cannot tell\n`,
            `${at}: ~/.claude/skills/mine leads to it\n`,
        ]);
    });

    test.each(ways)('a copy the link of a person leads to stays when %s', async (_what, plan) => {
        // Given - one copy, and a link to it where the new one would be
        const home = lair();
        home.copy(codexs);
        home.link('../../.codex/skills/lore', shared);

        // When - it is planned and its steps run
        const gone = await plan(home);
        gone.run();

        // Then - the plan names the link, which still reads
        expect(gone.says).toStrictEqual([
            `@fleet/lore: ~/${codexs} stays, since ~/${shared} leads to it: codex still reads the skill lore there; remove that folder yourself if you no longer want it`,
        ]);
        expect(home.holds(shared)).toBe(true);
    });
});
