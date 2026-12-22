import { ENGINE_ACTS, PAST, rebuildUnavailable } from '../../../../application/fleet/commands.ts';
import type { Answer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import type { Link, Told, Word } from '../watched.ts';
import { everyOf, isObject, textOf, unreadOf } from './asked.ts';
import create from './create.generated.json' with { type: 'json' };
import type { Known } from './placed.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { wiredOf } from './wired.ts';
import type { Asking } from './wired.ts';

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (answer: Answer, asking: Asking): Word =>
    asking.word === 'none'
        ? {}
        : {
              ...(asking.word === 'typed' && answer.kind === 'typed'
                  ? { typed: answer.name }
                  : { confirmed: true as const }),
              ...(asking.target === '' ? {} : { target: asking.target }),
          };

function keptMachine(asking: Asking, code: string): boolean {
    return asking.call === 'machines.create' && code === create.unfollowed;
}

// invariant: an act no contract of the engine carries, in the form the window gave it, or made on a machine this
// device does not hold, is never asked; every other is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
export async function run(
    link: Link,
    known: Known,
    call: Call,
    { answer, attempt }: { answer: Answer; attempt?: Attempt | undefined },
): Promise<Ran> {
    if (call.name === 'machines.rebuild') {
        return { kind: 'refused', said: rebuildUnavailable };
    }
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
                link,
                { call: asking.call, input: asking.input, word: wordOf(answer, asking) },
                attempt,
            );
            if (told.kind !== 'answer') {
                return failureOf(asking, told, done.length);
            }
            const result = answerOf(asking, told.answer);
            if (result !== undefined) {
                return result;
            }
        } catch (error) {
            return refused(error instanceof Error ? error.message : String(error));
        }
        done.push(asking.whole ?? `${PAST[call.name] ?? 'Done:'} ${asking.said}`.trim());
    }
    return { kind: 'done', said: done.join('; ') };
}

function failureOf(
    asking: Asking,
    told: Exclude<Told, { kind: 'answer' }>,
    completed: number,
): Ran {
    if (told.kind === 'failure' && keptMachine(asking, told.failure.code)) {
        return {
            kind: 'refused',
            said: told.failure.when,
            completed: completed + 1,
            unfollowed: true,
        };
    }
    const failure = refusalOf(told);
    return asking.call === 'machines.create' && completed > 0
        ? { kind: 'refused', said: failure.said, completed }
        : failure;
}

function refusalOf(told: Exclude<Told, { kind: 'answer' }>): Ran {
    if (told.kind !== 'failure') {
        return { kind: 'refused', said: unreadOf(told, 'an answer') };
    }
    const { code, subject, when } = told.failure;
    const seen =
        code === refusals.needed
            ? subject?.match(/ Confirm with --seen (?<digest>[a-f0-9]{16}) --yes\.$/u)?.groups
                  ?.digest
            : undefined;
    if (seen !== undefined && subject !== undefined) {
        return { kind: 'refused', said: subject, seen };
    }
    return {
        kind: 'refused',
        said: code.startsWith('device.') ? `${code}: ${when}` : when,
    };
}

function changeOf(row: unknown) {
    const machine = textOf(row, 'machine');
    const status = textOf(row, 'status');
    const code = textOf(row, 'code');
    if (machine === undefined || status === undefined) {
        return;
    }
    if (code !== undefined || status === 'failed') {
        return { ok: false, said: `${machine} failed${code === undefined ? '' : ` (${code})`}` };
    }
    if (status === 'set' || status === 'unchanged') {
        return { ok: true, said: `${machine} ${status === 'set' ? 'applied' : 'unchanged'}` };
    }
    return { ok: false, said: `${machine} pending (${status})` };
}

function settingResult(asking: Asking, answer: unknown): Ran {
    const name = asking.input.name ?? '';
    const shared = asking.input.all === 'true' || asking.input['with-machines'] === 'true';
    const rows = isObject(answer) ? answer.machines : undefined;
    if (rows === undefined && asking.whole !== undefined && !shared) {
        return { kind: 'done', said: asking.whole };
    }
    const changes = everyOf(rows, changeOf);
    if (changes === undefined || (!shared && changes.length === 0)) {
        return { kind: 'refused', said: `${name} · could not read application results` };
    }
    const summary = shared ? asking.whole : name;
    return {
        kind: changes.every((change) => change.ok) ? 'done' : 'refused',
        said: [summary, ...changes.map((change) => change.said)].join(' · '),
    };
}

function answerOf(asking: Asking, answer: unknown): Ran | undefined {
    if (asking.call === 'devices.reach' && isObject(answer) && answer.answers === false) {
        return { kind: 'refused', said: textOf(answer, 'says') ?? 'No answer' };
    }
    return asking.call.startsWith('settings.') ? settingResult(asking, answer) : undefined;
}
