import type { Step } from '../../../../kernel/step/step.ts';
import { escalates } from '../../contract/modes.ts';
import { spokenBy } from '../domain/handed.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';

// value: the names in a shell's words: `curl x | /usr/bin/sudo sh` names /usr/bin/sudo.
function namesIn(word: string): readonly string[] {
    return word.split(/[^\p{L}\p{Nd}._/+-]+/u).filter((one) => one !== '');
}

// invariant: a step that is no admin step runs as the user, judged by the guard of `packages/core/engine/system` that judges
// the engine's own steps. One whose program, or any name in the words it runs, is a program that reaches root by
// itself refuses the whole plan before anything runs; with no guard handed, every such step does. An input
// is read as words too, for a shell runs it or a program is told it, save one that is data: the body of a script
// fetched, or the text of a file placed.
export function asUser(handed: Pick<Handed, 'escalates'>, acts: readonly Act[]): void {
    for (const act of acts.filter((one) => !one.step.root())) {
        const guard = handed.escalates;
        const carried = act.fetched || act.data === true;
        const words = carried ? act.step.run() : spokenBy(act.step);
        if (guard === undefined || words.some((word) => namesIn(word).some(guard))) {
            throw escalates.of(`${act.plugin}: ${titleOf(act.step)}`);
        }
    }
}

// value: whether a step runs confined on a Mac: a script, whose writes are not declared, that is no admin step.
export function confined(act: Act): boolean {
    return act.step.unknown()[1] && !act.step.root();
}

// value: a step as a failure names it: the first line of its words, without the lines of a file it shows.
export function titleOf(step: Step): string {
    const [title = ''] = step.does().split('\n');
    return title.endsWith(':') && title !== step.does() ? title.slice(0, -1) : title;
}
