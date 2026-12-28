import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    carried,
    commit,
    context,
    dev,
    later,
    loreSteps,
    noRoot,
    prepared,
    skilled,
    sourceOf,
    sumOf,
} from '../../../__tests__/plugin/agented.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { changed } from '../../../contract/documents.ts';

// invariant: an engine before this one marked what it placed with the sum of every byte of the plugin. A home it marked is
// read by that sum, so a new engine places nothing again for the mark alone.
describe('marked', () => {
    afterEach(settled);

    test('a skill an older engine marked is placed again only once its plugin changes', async () => {
        // Given - a skill in the folder of an agent, its mark as an older engine wrote it
        const lore = skilled(commit);
        const machine = dev(lore, ['claude']);
        const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };
        machine.homeFiles.set('.claude/skills/lore', null);
        machine.homeFiles.set(
            '.claude/skills/lore/.spwn-skill',
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sourceOf(lore)}\n`,
        );

        // When - the same file is planned, then one with a comment more
        const same = await loreSteps(machine, documents);
        machine.library.set('@fleet/lore', `# what it is for\n${lore}`);
        const other = await loreSteps(machine, documents);

        // Then - the same file plans nothing, and any byte is a change to a mark that knows no better
        expect([same, other.length]).toStrictEqual([[], 1]);
    });

    // invariant: a step that ends well and leaves a skill says so, and what it says reaches the person: at the end of an
    // apply, and of an update run by itself.
    test('a skill its step left is said once the step ran', async () => {
        // Given - a skill an older engine placed at another commit, then edited
        const machine = dev(skilled(commit), ['claude']);
        const place = '.claude/skills/lore';
        machine.homeFiles.set(place, null);
        machine.homeFiles.set(`${place}/SKILL.md`, 'mine\n');
        machine.homeFiles.set(
            `${place}/.spwn-skill`,
            `https://github.com/someone/lore.git skills/lore ${later}\n`,
        );

        // When - the file is carried, then the plugin installed by itself
        const plan = await prepared(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });
        const [, failed, applied = []] = (await plan?.carry?.(given(context), noRoot)) ?? [[]];
        const [exit, output] = await machine.command(...installing('@fleet/claude', '@fleet/lore'));

        // Then - each names it and why
        const says = `@fleet/lore: ~/${place} stays: it changed after Spwn placed it`;
        expect([failed, applied, exit]).toStrictEqual([undefined, [says], 0]);
        expect(strict(output, changed).notices).toStrictEqual([says]);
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

    test('an older copy that stays, marked by an older engine, makes no change of words alone', async () => {
        // Given - the skill as this engine marks it, beside an older copy of another commit marked with every byte
        const lore = skilled(commit);
        const machine = dev(lore, ['codex']);
        const documents = { plugins: '["@fleet/codex","@fleet/lore"]' };
        for (const [folder, at, sum] of [
            ['.agents/skills/lore', commit, sumOf(lore)],
            ['.codex/skills/lore', later, sourceOf(lore)],
        ] as const) {
            const mark = `https://github.com/someone/lore.git skills/lore ${at} @fleet/lore ${sum}\n`;
            machine.homeFiles.set(folder, null);
            machine.homeFiles.set(`${folder}/.spwn-skill`, mark);
        }

        // When - the file that copy was placed from is planned, then one with a comment more, then one of another commit
        const counts: number[] = [];
        for (const text of [lore, `# what it is for\n${lore}`, skilled(later)]) {
            machine.library.set('@fleet/lore', text);
            const steps = await loreSteps(machine, documents);
            counts.push(steps.length);
        }

        // Then - the comment, there or taken out, places nothing again, and what the plugin does does
        expect(counts).toStrictEqual([0, 0, 1]);
    });

    test('an older copy still speaks for its plugin beside a new one of another plugin', async () => {
        // Given - a copy an older engine marked with every byte, and the shared folder held by another plugin
        const lore = skilled(commit);
        const machine = dev(lore, ['codex']);
        const documents = { plugins: '["@fleet/codex","@fleet/lore"]' };
        for (const [folder, plugin, sum] of [
            ['.agents/skills/lore', '@fleet/other', `sha256:${'c'.repeat(64)}`],
            ['.codex/skills/lore', '@fleet/lore', sourceOf(lore)],
        ] as const) {
            const mark = `https://github.com/someone/lore.git skills/lore ${commit} ${plugin} ${sum}\n`;
            machine.homeFiles.set(folder, null);
            machine.homeFiles.set(`${folder}/.spwn-skill`, mark);
        }

        // When - the plugin is carried on the word of its owner
        const failed = await carried(machine, documents, given(context));

        // Then - it takes the shared folder with the sum that older mark says, so its plugin is not said changed
        expect([failed, machine.homeFiles.get('.agents/skills/lore/.spwn-skill')]).toStrictEqual([
            undefined,
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sourceOf(lore)}\n`,
        ]);
    });
});
