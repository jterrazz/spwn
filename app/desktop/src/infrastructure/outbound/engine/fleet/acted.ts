import { ENGINE_ACTS, PAST } from '../../../../application/fleet/commands.ts';
import type { Answer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { once } from '../watched.ts';
import type { Link, Word } from '../watched.ts';
import { unreadOf } from './asked.ts';
import create from './create.generated.json' with { type: 'json' };
import type { Known } from './placed.ts';
import { wiredOf } from './wired.ts';
import type { Asking } from './wired.ts';

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (answer: Answer, asking: Asking): Word => ({
    ...(asking.word === 'typed' && answer.kind === 'typed'
        ? { typed: answer.name }
        : { confirmed: true as const }),
    ...(asking.target === '' ? {} : { target: asking.target }),
});

function keptMachine(asking: Asking, code: string): boolean {
    return asking.call === 'machines.create' && code === create.unfollowed;
}

// invariant: an act no contract of the engine carries, in the form the window gave it, or made on a machine this
// device does not hold, is never asked; every other is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
export async function run(link: Link, known: Known, call: Call, answer: Answer): Promise<Ran> {
    const askings = wiredOf(call, known);
    if (askings === undefined || askings.some((one) => !ENGINE_ACTS.has(one.call))) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const done: string[] = [];
    const refused = (said: string): Ran => ({
        ...(call.name === 'machines.create' && done.length > 0 ? { completed: done.length } : {}),
        kind: 'refused',
        said,
    });
    for (const asking of askings) {
        try {
            const told = await once(
                link.transport,
                asking.call,
                asking.input,
                wordOf(answer, asking),
            );
            if (told.kind === 'failure' && keptMachine(asking, told.failure.code)) {
                return {
                    kind: 'refused',
                    said: told.failure.when,
                    completed: done.length + 1,
                    unfollowed: true,
                };
            }
            if (told.kind !== 'answer') {
                return refused(
                    told.kind === 'failure' ? told.failure.when : unreadOf(told, 'an answer'),
                );
            }
        } catch (error) {
            return refused(error instanceof Error ? error.message : String(error));
        }
        done.push(asking.whole ?? `${PAST[call.name] ?? 'Done:'} ${asking.said}`.trim());
    }
    return { kind: 'done', said: done.join('; ') };
}
