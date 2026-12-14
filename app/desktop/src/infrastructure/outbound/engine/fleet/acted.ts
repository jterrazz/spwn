import { ENGINE_ACTS, PAST } from '../../../../application/fleet/commands.ts';
import type { Answer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { once } from '../watched.ts';
import type { Link, Word } from '../watched.ts';
import { unreadOf } from './asked.ts';
import { wiredOf } from './wired.ts';
import type { Asking } from './wired.ts';

// value: the digest of the plan last served to the window for each machine, which an apply on it is handed.
export type Seen = Map<string, string>;

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (answer: Answer, asking: Asking): Word => ({
    ...(asking.word === 'typed' && answer.kind === 'typed'
        ? { typed: answer.name }
        : { confirmed: true as const }),
    ...(asking.target === '' ? {} : { target: asking.target }),
});

// invariant: an apply is handed the digest of the plan the window read of that machine and drew, so only that plan
// runs; with no plan read here it is never asked, since the engine would then run a plan nobody saw.
function inputOf(asking: Asking, seen: Seen): Asking['input'] | undefined {
    if (asking.call !== 'machinefile.apply') {
        return asking.input;
    }
    const digest = seen.get(asking.target);
    return digest === undefined ? undefined : { ...asking.input, seen: digest };
}

// invariant: an act no contract of the engine carries, in the form the window gave it, is never asked; every other
// is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
export async function run(link: Link, seen: Seen, call: Call, answer: Answer): Promise<Ran> {
    const askings = wiredOf(call);
    if (askings === undefined || askings.some((one) => !ENGINE_ACTS.has(one.call))) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const done: string[] = [];
    for (const asking of askings) {
        const input = inputOf(asking, seen);
        if (input === undefined) {
            return {
                kind: 'refused',
                said: `the plan of ${asking.target} was not read here: open its Machinefile tab, then apply`,
            };
        }
        const told = await once(link.transport, asking.call, input, wordOf(answer, asking));
        if (told.kind !== 'answer') {
            return {
                kind: 'refused',
                said: told.kind === 'failure' ? told.failure.when : unreadOf(told, 'an answer'),
            };
        }
        if (asking.call === 'machinefile.apply') {
            seen.delete(asking.target);
        }
        done.push(`${PAST[call.name] ?? 'Done:'} ${asking.said}`.trim());
    }
    return { kind: 'done', said: done.join('; ') };
}
