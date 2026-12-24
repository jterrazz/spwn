import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    carried,
    commit,
    context,
    dev,
    noRoot,
    prepared,
    served,
    skilled,
} from '../__setup__/agented.ts';

// invariant: what a home says of a skill in its mark, and what a step found there, reaches the person.
describe('marked', () => {
    afterEach(settled);

    // invariant: a step that ends well and leaves a skill says so, and what it says reaches the person at the end of an
    // apply.
    test('a skill its step left is said once the step ran', async () => {
        // Given - a skill Spwn placed, whose plugin's file then gives a server in its place
        const machine = dev(skilled(commit), ['claude']);
        const place = '.claude/skills/lore';
        const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };
        await carried(machine, documents, given(context));
        machine.library.set('@fleet/lore', served(false));

        // When - its take-back is planned, a person edits the skill, then the plan is carried
        const plan = await prepared(machine, documents);
        machine.homeFiles.set(`${place}/SKILL.md`, 'mine\n');
        const [, failed, applied = []] = (await plan?.carry?.(given(context), noRoot)) ?? [[]];

        // Then - it stays, and the end of the apply names it and why
        expect([failed, applied, machine.homeFiles.has(place)]).toStrictEqual([
            undefined,
            [`@fleet/lore: ~/${place} stays: it is no longer as Spwn placed it`],
            true,
        ]);
    });

    test('a plugin taken back names its skill whose mark was emptied', async () => {
        // Given - a skill of the plugin, its mark emptied by a person
        const machine = dev(skilled(commit), ['claude']);
        machine.homeFiles.set('.claude/skills/lore', null);
        machine.homeFiles.set('.claude/skills/lore/.spwn-skill', '');

        // When - the file drops the plugin
        const plan = await prepared(machine, { plugins: '["@fleet/claude"]' }, ['@fleet/lore']);

        // Then - the plan says where it stays
        expect(plan?.notices).toStrictEqual([
            '@fleet/lore: ~/.claude/skills/lore stays, since its .spwn-skill no longer says what Spwn placed there: the agents still read it',
        ]);
    });
});
