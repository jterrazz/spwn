import { settled } from '@spwn/test/double';

import {
    carried,
    commit,
    dev,
    later,
    loreNotices,
    loreSteps,
    skilled,
    sumOf,
} from '../../../__tests__/plugin/agented.ts';

const lore = skilled(commit);

// value: the mark of the skill as `@fleet/lore` placed it, or as another plugin did.
function marked(plugin = '@fleet/lore', at = commit): string {
    return `https://github.com/someone/lore.git skills/lore ${at} ${plugin} ${sumOf(lore)}\n`;
}

const documents = { plugins: '["@fleet/codex","@fleet/gemini","@fleet/lore"]' };
const placed = `@fleet/lore: place the skill lore for codex and gemini in ~/.agents/skills/lore, from someone/lore skills/lore at ${commit}`;
const back = (command: string): string =>
    `@fleet/lore: take back the skill lore of ${command} from ~/.${command}/skills/lore, where Spwn placed it, unless a file there changed; a link of yours to it from elsewhere will lead nowhere`;

function both(): ReturnType<typeof dev> {
    return dev(lore, ['codex', 'gemini']);
}

// invariant: Codex and Gemini CLI read one folder of skills, `~/.agents/skills`, so a skill is placed there once for
// both; a copy an older Spwn placed in the folder of either goes once the shared one stands, and only while it is
// exactly what Spwn placed.
describe('moved', () => {
    afterEach(settled);

    test('the copies an older Spwn placed are taken back once the shared one is placed', async () => {
        // Given - the skill in each agent's own folder, by an older Spwn, beside one of the owner's
        const machine = both();
        for (const command of ['codex', 'gemini']) {
            machine.homeFiles.set(`.${command}/skills/lore`, null);
            machine.homeFiles.set(`.${command}/skills/lore/.spwn-skill`, marked());
        }
        machine.homeFiles.set('.codex/skills/own', null);

        // When - the plugins are planned, carried with nobody there, and planned again
        const first = await loreSteps(machine, documents);
        const failed = await carried(machine, documents);
        const again = await loreSteps(machine, documents);

        // Then - one copy is left, the owner's stays, and nothing more is planned
        expect(first).toStrictEqual([placed, back('codex'), back('gemini')]);
        expect(failed).toBeUndefined();
        expect(
            ['.agents/skills/lore', '.codex/skills/own'].map((one) => machine.homeFiles.has(one)),
        ).toStrictEqual([true, true]);
        expect(
            ['codex', 'gemini'].filter((one) =>
                machine.homeFiles.has(`.${one}/skills/lore/.spwn-skill`),
            ),
        ).toStrictEqual([]);
        expect(again).toStrictEqual([]);
    });

    test.each([
        [
            'the owner has a folder of that name in the shared place',
            '.agents/skills/lore',
            marked(),
        ],
        ['no mark says Spwn placed it', undefined, undefined],
        ['another plugin placed it', undefined, marked('@fleet/other')],
    ])('the older copy stays when %s', async (_why, owned, mark) => {
        // Given - a folder of the skill where an older Spwn placed it for Codex
        const machine = both();
        machine.homeFiles.set('.codex/skills/lore', null);
        if (mark !== undefined) {
            machine.homeFiles.set('.codex/skills/lore/.spwn-skill', mark);
        }
        if (owned !== undefined) {
            machine.homeFiles.set(owned, null);
        }

        // When - the plugins are planned
        const said = await loreSteps(machine, documents);
        const notices = await loreNotices(machine, documents);

        // Then - it is not taken back, and the shared copy is placed only where nothing is
        expect(said).toStrictEqual(owned === undefined ? [placed] : []);
        expect(notices).toHaveLength(owned === undefined ? 0 : 1);
    });

    test('the older copy stays when the machine has no git to place the new one', async () => {
        // Given - the older copy, on a machine with no git
        const machine = both();
        machine.held.delete('git');
        machine.homeFiles.set('.codex/skills/lore', null);
        machine.homeFiles.set('.codex/skills/lore/.spwn-skill', marked());

        // When - the plugins are planned
        const said = await loreSteps(machine, documents);

        // Then - nothing is planned
        expect(said).toStrictEqual([]);
    });

    test('an older copy at another commit stays, and the plan says where', async () => {
        // Given - the older copy at another commit
        const machine = both();
        machine.homeFiles.set('.gemini/skills/lore', null);
        machine.homeFiles.set('.gemini/skills/lore/.spwn-skill', marked('@fleet/lore', later));

        // When - the plugins are planned
        const said = await loreSteps(machine, documents);
        const notices = await loreNotices(machine, documents);

        // Then - the shared one alone is placed, and one line says where the older one is
        expect(said).toStrictEqual([placed]);
        expect(notices).toStrictEqual([
            '@fleet/lore: ~/.gemini/skills/lore stays, since it changed or Spwn cannot tell that it did not: gemini may list the skill lore twice; remove that folder yourself if you no longer want it',
        ]);
    });
});
