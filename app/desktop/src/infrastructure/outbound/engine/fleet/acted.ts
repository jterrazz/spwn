import { ENGINE_ACTS, PAST, unavailable } from '../../../../application/fleet/commands.ts';
import type { Answer, Guest, Progress, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import { operationOf as readOperation } from '../operation.ts';
import { why } from '../unread.ts';
import type { Link, Told } from '../watched.ts';
import { questioned, worded } from '../worded.ts';
import { everyOf, isObject, listOf, numberOf, textOf } from './asked.ts';
import type { Asking } from './asking.ts';
import create from './create.generated.json' with { type: 'json' };
import { operationOf } from './documents.ts';
import { evidence } from './installed.ts';
import { objection } from './leftovers.ts';
import { movedOf, stoppedOf } from './moved.ts';
import { nextOf, wayOutOf } from './offered.ts';
import { placedOf, shownAs } from './placed.ts';
import type { Known } from './placed.ts';
import { reaskedOf } from './reasked.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { requestOf, serviceOf } from './requested.ts';
import { wiredOf } from './wired.ts';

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

type Running = {
    readonly answer: Answer;
    readonly attempt?: Attempt | undefined;
    readonly progress?: Progress | undefined;
};

function endedOf(known: Known, call: Call, asking: Asking, answer: unknown): Ran | undefined {
    const { machine: on = '' } = asking.input;
    return movedOf(call, shownAs(known, on) ?? on, answer) ?? answerOf(call, asking, answer);
}

// invariant: an act no contract of the engine carries, in the form the window gave it, or made on a machine this
// device does not hold, is never asked; every other is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
export async function run(
    link: Link,
    known: Known,
    call: Call,
    { answer, attempt, progress }: Running,
): Promise<Ran> {
    if (call.name === 'machines.rebuild') {
        return { kind: 'refused', said: unavailable };
    }
    const askings = askingsOf(call, known);
    if (askings === undefined || askings.some((one) => !ENGINE_ACTS.has(one.call))) {
        return { kind: 'refused', said: 'Not available yet.' };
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
            const objected =
                call.reviewedDisk &&
                (await objection(link, known, call, { answer, target: asking.target }));
            if (objected !== undefined) {
                return refused(objected);
            }
            const shown = shownAs(known, asking.target);
            const asked = requestOf(call, asking, { answer, shown });
            const told = await once(link, asked, attempt, claims(asking, done.length, progress));
            if (told.kind !== 'answer') {
                return refusedOf(call, asking, told, done.length);
            }
            proof = evidence(asking.call, told.answer, guests, progress);
            const result = endedOf(known, call, asking, told.answer);
            if (result !== undefined) {
                return result.kind === 'done' ? { ...result, ...proof } : result;
            }
            done.push(`${resultOf(asking, call.name)}${notedOf(asking, told.answer)}`);
        } catch (error) {
            return refused(error instanceof Error ? error.message : String(error));
        }
    }
    return {
        kind: 'done',
        said: done.join('; '),
        ...nextOf(call),
        ...proof,
    };
}

// value: what the engine says beside a start that is done, a secret not handed, for whoever asked it.
function notedOf(asking: Asking, answer: unknown): string {
    const starts = ['machines.restart', 'machines.start'].includes(asking.call);
    const note = starts ? textOf(answer, 'note') : undefined;
    return note === undefined ? '' : `. ${note}`;
}

function resultOf(asking: Asking, name: string): string {
    const past = PAST[name];
    return asking.whole ?? (past === undefined ? 'Done' : `${past} ${asking.said}`.trim());
}

// value: what an act names already, its machine as the engine knows it first: no refusal says it twice.
const namedBy = ({ said, target }: Asking): readonly string[] => [target, said];

function refusedOf(call: Call, asking: Asking, told: Unanswered, completed: number): Ran {
    const way =
        told.kind === 'failure'
            ? (reaskedOf(call, told.failure) ??
              stoppedOf(call, told.failure) ??
              wayOutOf(call, told.failure, asking))
            : undefined;
    return way?.kind === 'refused' && completed > 0
        ? { ...way, completed }
        : (way ?? failureOf(asking, told, completed));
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
            said: worded(told.failure, namedBy(asking)),
            ...(told.failure.code === create.unread ? { stale: true as const } : {}),
            ...(completed > 0 ? { completed } : {}),
        };
    }
    if (told.kind === 'failure' && asking.call === 'accounts.sign-in') {
        return { kind: 'refused', said: told.failure.when };
    }
    const failure = refusalOf(told, namedBy(asking));
    return asking.call === 'machines.create' && completed > 0
        ? { kind: 'refused', said: failure.said, completed }
        : failure;
}

function refusalOf(told: Unanswered, known: readonly string[]): Ran {
    if (told.kind !== 'failure') {
        return {
            kind: 'refused',
            said: told.kind === 'absent' ? 'no engine answers' : why(told, 'an answer'),
        };
    }
    const { code, subject } = told.failure;
    const seen =
        code === refusals.needed
            ? subject?.match(/ Confirm with --seen (?<digest>[a-f0-9]{16}) --yes\.$/u)?.groups
                  ?.digest
            : undefined;
    if (seen !== undefined && subject !== undefined) {
        return { kind: 'refused', said: questioned(subject), seen };
    }
    return { kind: 'refused', said: worded(told.failure, known) };
}

function changeOf(row: unknown) {
    const machine = textOf(row, 'machine');
    const status = textOf(row, 'status');
    const code = textOf(row, 'code');
    if (machine === undefined || status === undefined) {
        return;
    }
    if (code !== undefined || status === 'failed') {
        return { ok: false, said: `${machine} failed` };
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

// invariant: a share the private network did not take back yet is never said to be over.
function owedOf(asking: Asking, answer: unknown): Ran | undefined {
    const owed = everyOf(listOf(answer, 'owed') ?? [], (one) => numberOf(one, 'port'));
    return asking.call === 'ports.unshare' && owed?.includes(Number(asking.input.port)) === true
        ? {
              kind: 'done',
              said: `Port ${asking.input.port ?? ''} of ${asking.said} stays open on the private network for now. Spwn asks again until it closes.`,
          }
        : undefined;
}

const counted = (count: number, one: string, many: string): string =>
    `${count === 1 ? '1 check' : `${String(count)} checks`} ${count === 1 ? one : many}`;

// invariant: a look at the checks tells of the checks alone: an app still missing is none of them, so nothing here says
// invariant: that a machine is in order. A verdict this window cannot count keeps the engine's words.
function verdictOf(answer: Readonly<Record<string, unknown>>): string | undefined {
    const says = textOf(answer.verdict, 'says');
    const [differ, unread] = [
        numberOf(answer.verdict, 'differ'),
        numberOf(answer.verdict, 'unread'),
    ];
    if (says === undefined || differ === undefined || unread === undefined) {
        return says;
    }
    const wrong = [
        ...(differ === 0 ? [] : [counted(differ, 'fails', 'fail')]),
        ...(unread === 0 ? [] : [counted(unread, 'not read', 'not read')]),
    ];
    if (wrong.length > 0) {
        return wrong.join(', ');
    }
    return says === 'In order' ? 'Every check passes' : 'No checks';
}

function answerOf(call: Call, asking: Asking, answer: unknown): Ran | undefined {
    if (asking.call === 'checks.run' && isObject(answer)) {
        const verdict = verdictOf(answer);
        if (verdict !== undefined) {
            return { kind: 'done', said: `${asking.said} · ${verdict}` };
        }
    }
    if (asking.call === 'devices.reach' && isObject(answer) && answer.answers === false) {
        return {
            kind: 'refused',
            said: textOf(answer, 'says') ?? 'No answer',
            unanswered: true,
        };
    }
    if (asking.call === 'accounts.sign-in') {
        return { kind: 'done', said: signInOf(serviceOf(call), asking.said, answer) };
    }
    return asking.call.startsWith('settings.')
        ? settingResult(asking, answer)
        : owedOf(asking, answer);
}
