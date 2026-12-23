import type { Step } from '../../../../kernel/step/step.ts';
import { says, unplacesSkill } from './agented.ts';
import type { Placed } from './agented.ts';

// value: how a skill Spwn placed stands: as its mark says it was placed, or changed since; none where the mark, an older
// Spwn's, says nothing of what was placed.
export type Kept = 'changed' | 'same' | undefined;

// invariant: Spwn takes back only what it placed, identical: a skill changed since, or one whose mark cannot tell, stays,
// and the plan names it and why.
export function takesSkill(plugin: string, placed: Placed, kept: Kept): Step {
    if (kept === 'same') {
        return unplacesSkill(plugin, placed);
    }
    const { command, name, place } = placed;
    const why =
        kept === 'changed'
            ? 'it changed after Spwn placed it'
            : 'Spwn kept no record of what it placed there and cannot tell whether it changed';
    const reader = command === '' ? 'the agents still read' : `${command} still reads`;
    return says(plugin, `~/${place} stays, since ${why}: ${reader} the skill ${name} there`);
}
