import { ENGINE_ACTS, PAST, rebuildUnavailable } from '../../../../application/fleet/commands.ts';
import type { Answer, Guest, Progress, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { serviceName } from '../../../../application/fleet/said.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { once } from '../deadline.ts';
import { operationOf as readOperation } from '../operation.ts';
import type { Request } from '../transport.ts';
import type { Failure, Link, Told, Word } from '../watched.ts';
import { everyOf, isObject, textOf, unreadOf } from './asked.ts';
import create from './create.generated.json' with { type: 'json' };
import { operationOf } from './documents.ts';
import { evidence } from './installed.ts';
import { objection } from './leftovers.ts';
import { nextOf, wayOutOf } from './offered.ts';
import { placedOf } from './placed.ts';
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

function claimed(raw: unknown, call: string): ReturnType<typeof operationOf> | undefined {
    const operation = readOperation(raw);
    return operation?.call === call &&
        operation.target.kind === 'machine' &&
        operation.id !== '' &&
        operation.target.name !== ''
        ? operationOf(operation)
        : undefined;
}

const serviceOf = (call: Call): string => serviceName(text(call, 'account'), call.windowService);

// invariant: a service that waits for an answer typed in a terminal never ends here: the owner is told where to go, and
// invariant: may stop waiting, which is never said to stop the sign-in.
function stuckOf(call: Call, { said }: Asking, away?: () => void): Pick<Request, 'stuck'> {
    return call.name === 'accounts.sign-in'
        ? {
              stuck: {
                  away,
                  left: `Spwn no longer waits for the sign-in to ${serviceOf(call)} on ${said}. It may still be running there.`,
                  said: `${serviceOf(call)} may be waiting for an answer. Sign in from a terminal on ${said}, or stop waiting.`,
              },
          }
        : {};
}

// invariant: `unproved` is the name typed under the sentence of the doubt, and is sent for no other question.
const provenOf = (call: Call, answer: Answer): Asking['input'] =>
    ['images.delete', 'images.update'].includes(call.name) &&
    call.unproved &&
    answer.kind === 'typed' &&
    answer.name === text(call, 'image')
        ? { unproved: answer.name }
        : {};

const requestOf = (call: Call, asking: Asking, answer: Answer, away?: () => void): Request => ({
    call: asking.call,
    input: { ...asking.input, ...provenOf(call, answer) },
    word: wordOf(answer, asking),
    ...stuckOf(call, asking, away),
});

type Unanswered = Exclude<Told, { kind: 'answer' }>;

// value: what an act asks, each saying its machine as its person calls it.
function askingsOf(call: Call, known: Known): readonly Asking[] | undefined {
    return wiredOf(call, known)?.map((one) => ({
        ...one,
        said: placedOf(known, one.said)?.names[1] ?? one.said,
    }));
}

const claims = (asking: Asking, index: number, progress?: Progress) => (raw: unknown) => {
    const operation = claimed(raw, asking.call);
    if (operation) {
        progress?.(operation, index);
    }
};

// invariant: an act no contract of the engine carries, in the form the window gave it, or made on a machine this
// device does not hold, is never asked; every other is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
export async function run(
    link: Link,
    known: Known,
    call: Call,
    {
        answer,
        attempt,
        away,
        progress,
    }: {
        readonly answer: Answer;
        readonly attempt?: Attempt | undefined;
        readonly away?: () => void;
        readonly progress?: Progress | undefined;
    },
): Promise<Ran> {
    if (call.name === 'machines.rebuild') {
        return { kind: 'refused', said: rebuildUnavailable };
    }
    const askings = askingsOf(call, known);
    if (askings === undefined || askings.some((one) => !ENGINE_ACTS.has(one.call))) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const done: string[] = [];
    const guests: Guest[] = [];
    let proof: ReturnType<typeof evidence> = {};
    const refused = (said: string): Ran => ({
        ...(call.name === 'machines.create' && done.length > 0 ? { completed: done.length } : {}),
        kind: 'refused',
        said,
    });
    for (const asking of askings) {
        try {
            const why =
                call.reviewedDisk &&
                (await objection(link, known, call, { answer, target: asking.target }));
            if (why !== undefined) {
                return refused(why);
            }
            const asked = requestOf(call, asking, answer, away);
            const told = await once(link, asked, attempt, claims(asking, done.length, progress));
            if (told.kind !== 'answer') {
                return refusedOf(call, asking, told, done.length);
            }
            proof = evidence(asking.call, told.answer, guests, progress);
            const result = answerOf(call, asking, told.answer);
            if (result !== undefined) {
                return result.kind === 'done' ? { ...result, ...proof } : result;
            }
        } catch (error) {
            return refused(error instanceof Error ? error.message : String(error));
        }
        done.push(resultOf(asking, call.name));
    }
    return {
        kind: 'done',
        said: done.join('; '),
        ...nextOf(call),
        ...proof,
    };
}

function resultOf(asking: Asking, name: string): string {
    return asking.whole ?? `${PAST[name] ?? 'Done:'} ${asking.said}`.trim();
}

function reason(failure: Failure): string {
    if (
        [failure.when, failure.subject, failure.said].some(
            (value) => value?.includes('Virtualization is not available on this hardware') === true,
        )
    ) {
        return 'Virtualization is not available on this hardware. Choose a Mac with virtualization support.';
    }
    const cause = failure.holds;
    if (cause) {
        return reason(cause);
    }
    const detail = failure.said ?? failure.subject ?? '';
    const words = detail ? [failure.when, detail].join(' · ') : failure.when;
    return failure.repair === undefined ? words : [words, failure.repair].join(' · ');
}

function refusedOf(call: Call, asking: Asking, told: Unanswered, completed: number): Ran {
    const way = told.kind === 'failure' ? wayOutOf(call, told.failure) : undefined;
    return way ?? failureOf(asking, told, completed);
}

function failureOf(asking: Asking, told: Unanswered, completed: number): Ran {
    if (told.kind === 'failure' && keptMachine(asking, told.failure.code)) {
        return {
            kind: 'refused',
            said: told.failure.when,
            completed: completed + 1,
            unfollowed: true,
        };
    }
    if (
        told.kind === 'failure' &&
        told.failure.code !== refusals.needed &&
        ['machines.create', 'machines.start', 'machinefile.apply', 'checks.run'].includes(
            asking.call,
        )
    ) {
        return {
            kind: 'refused',
            said: reason(told.failure),
            ...(completed > 0 ? { completed } : {}),
        };
    }
    const failure = refusalOf(told);
    return asking.call === 'machines.create' && completed > 0
        ? { kind: 'refused', said: failure.said, completed }
        : failure;
}

function refusalOf(told: Unanswered): Ran {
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

// invariant: a sign-in that ran proves no session (extensions/accounts/README.md): what the service printed is shown,
// invariant: for it can hold the code the owner is asked for.
function signInOf(service: string, said: string, answer: unknown): string {
    const printed = textOf(answer, 'code')?.replaceAll(/\s+/gu, ' ').trim() ?? '';
    const ran = `The sign-in to ${service} ran on ${said}`;
    return printed === '' ? `${ran}. Check Accounts for the result.` : `${ran}: ${printed}`;
}

function answerOf(call: Call, asking: Asking, answer: unknown): Ran | undefined {
    if (asking.call === 'checks.run' && isObject(answer)) {
        const verdict = textOf(answer.verdict, 'says');
        if (verdict !== undefined) {
            return { kind: 'done', said: `${asking.said} · ${verdict}` };
        }
    }
    if (asking.call === 'devices.reach' && isObject(answer) && answer.answers === false) {
        return { kind: 'refused', said: textOf(answer, 'says') ?? 'No answer' };
    }
    if (asking.call === 'accounts.sign-in') {
        return { kind: 'done', said: signInOf(serviceOf(call), asking.said, answer) };
    }
    return asking.call.startsWith('settings.') ? settingResult(asking, answer) : undefined;
}
