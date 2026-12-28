import type { Attempt, Hearing, Pending } from '../../../application/fleet/read.ts';
import { sayComing, triesOf } from './coming.ts';
import refusals from './fleet/refusals.generated.json' with { type: 'json' };
import { acts } from './transport.ts';
import type { Request } from './transport.ts';
import { parsed } from './watched.ts';
import type { Failure, Heard, Link, Told, Transport } from './watched.ts';

// value: how long a read is waited for before it is unread: the 30 s the engine gives one (apps/engine/bounded.ts,
// value: `readWait`), and 2 s for its word to arrive, since it alone knows what it waited for.
export const DEADLINE = 32_000;
// value: the same for a read that plans a file on a guest, which the engine gives 90 s (`planWait` there).
export const PLAN_DEADLINE = 92_000;

const PLANNING: ReadonlySet<string> = new Set(['machinefile.list', 'machinefile.plan']);

const OPEN: unique symbol = Symbol('line');

// invariant: a transport as every other module holds it: a value to hand on. Its key is this module's own, so nothing
// invariant: else can call it, name it or narrow it, and no call is asked without its alarms.
export type Line = { readonly [OPEN]: Transport };

export function sealed(transport: Transport): Line {
    return { [OPEN]: transport };
}

type Stop = () => void;
// value: the streams that may stay silent for good: they tell changes, and there may be none.
type Silent = 'facts.watch' | 'operations.watch';
type Quiet<Call extends string> = [Call] extends [Silent] ? unknown : { readonly quiet?: never };
type Options = {
    readonly begun?: () => void;
    readonly report?: ((read: Pending) => void) | undefined;
    readonly resumeAfter?: () => number;
    readonly ready?: () => boolean;
    readonly stream?: boolean;
    readonly quiet?: boolean;
    readonly accept?: (told: Told) => boolean;
    readonly operated?: ((operation: unknown) => void) | undefined;
    readonly expired?: (said: string) => void;
    readonly attempt?: Attempt | undefined;
    readonly coming?: Hearing['coming'];
};
const nothing = () => undefined;
const dated = (read: Pending, last: number | undefined): Pending =>
    last === undefined ? read : { ...read, last };

// value: how long one request is waited for, by its call and the machine it names.
function deadlineOf({ call, input }: Request): number {
    const { machine } = input;
    return PLANNING.has(call) && machine !== undefined && machine !== 'This Mac'
        ? PLAN_DEADLINE
        : DEADLINE;
}

function notices(link: Link, asked: Request, options: Options) {
    const { call, input } = asked;
    const act = acts(asked);
    const key = act ? '' : JSON.stringify([call, input]);
    const group = call === 'engine.judge' || call === 'engine.status' ? 'engine' : key;
    const id = Symbol(call);
    const { waits } = link;
    let followed = false;
    let coming = false;
    // invariant: the operation of an act speaks for it: once heard, the act says nothing of its own wait.
    function operated(operation: unknown) {
        if (act) {
            show();
            followed = true;
        }
        options.operated?.(operation);
    }
    function show(read?: Pending) {
        coming &&= read?.kind !== 'unread';
        if (followed) {
            return;
        }
        const pending = read && { ...dated(read, waits?.dates.get(key)), call };
        waits?.update(id, options.attempt ? id : group, pending);
        options.attempt?.report?.(pending);
        if (pending) {
            options.report?.(pending);
        }
    }
    function date(told: Told) {
        if (act || !waits) {
            return;
        }
        if (
            told.kind === 'answer' ||
            (told.kind === 'failure' && told.failure.code === refusals.unseen)
        ) {
            waits.dates.set(key, link.timer.now?.().getTime() ?? Date.now());
        }
    }
    // invariant: a list still coming is one line with no button, kept from one try to the next.
    const hold = () => {
        coming = true;
        sayComing(options.coming, show);
    };
    return {
        act,
        deadline: deadlineOf(asked),
        show,
        date,
        operated,
        hold,
        held: () => coming,
        stuck: asked.stuck,
        begin: act ? undefined : options.report,
    };
}

// invariant: the two alarms own the slow and unread states. An act keeps its only outcome channel.
function alarms(
    link: Link,
    notice: ReturnType<typeof notices>,
    retry: Stop,
    expired: (said: string) => void,
) {
    const { act, deadline, show, stuck } = notice;
    if (!notice.held()) {
        notice.begin?.({ kind: 'waiting' });
    }
    const slow = link.timer.after(4000, () => {
        if (notice.held()) {
            return;
        }
        show(
            act
                ? { kind: 'waiting', acting: 'Waiting for the engine to finish.', calm: true }
                : { kind: 'waiting', retry },
        );
    });
    const limit = link.timer.after(deadline, () => {
        if (act) {
            show({
                kind: 'waiting',
                acting:
                    stuck?.said ?? 'Still waiting. The action may be running. Do not repeat it.',
                ...(stuck && {
                    leave: () => {
                        expired(stuck.left);
                    },
                }),
            });
        } else {
            expired('No response.');
        }
    });
    return () => {
        slow();
        limit();
        show();
    };
}

// invariant: each attempt owns its channel, its alarms and its single-use retry.
export function request<const Call extends string>(
    link: Link,
    asked: Request & { readonly call: Call },
    answer: (told: Told) => void,
    options: Options & Quiet<Call> = {},
): Stop {
    const notice = notices(link, asked, options);
    let stop: Stop = nothing;
    const tries = triesOf(link, notice, options);
    function start(): void {
        if (!tries.begin()) {
            return;
        }
        let waiting = options.quiet !== true;
        let resume: Stop = nothing;
        const { open, close } = channel(link, asked, { ...options, operated: notice.operated });
        function retry() {
            if (!waiting) {
                return;
            }
            stop();
            (options.attempt?.reopen ?? start)();
        }
        function expire(said: string) {
            clear();
            close();
            if (options.resumeAfter !== undefined) {
                resume = link.timer.after(options.resumeAfter(), retry);
            }
            if (options.expired && !options.attempt) {
                waiting = false;
            } else {
                notice.show({ kind: 'unread', said, retry });
            }
            options.expired?.(said);
        }
        const clear = waiting ? alarms(link, notice, retry, expire) : nothing;
        stop = () => {
            waiting = false;
            clear();
            resume();
            close();
        };
        open((told) => {
            if (waiting && options.stream === true) {
                clear();
            }
            waiting = false;
            notice.date(told);
            if (options.stream !== true || told.kind !== 'answer') {
                stop();
            }
            tries.heard(told, start, answer);
        }, expire);
    }
    start();
    return tries.leaving(() => {
        stop();
    });
}

export async function once(
    link: Link,
    asked: Request,
    attempt?: Attempt | Hearing,
    operated?: Options['operated'],
): Promise<Told> {
    const owner = acts(asked) || !attempt || !('signal' in attempt) ? undefined : attempt;
    return await new Promise((resolve) => {
        let stop: Stop = nothing;
        const lost = (said: string) => {
            resolve({ kind: 'lost', said });
        };
        const cancel = () => {
            stop();
            lost('Review cancelled.');
        };
        if (owner?.signal.aborted === true) {
            cancel();
            return;
        }
        owner?.signal.addEventListener('abort', cancel, { once: true });
        const answer = (told: Told) => {
            owner?.signal.removeEventListener('abort', cancel);
            resolve(told);
        };
        stop = request(link, asked, answer, {
            operated,
            attempt: owner,
            expired: lost,
            ...(attempt?.coming ? { coming: attempt.coming } : {}),
        });
    });
}

// value: a read the engine cut, in its words: the machine it waited for, when it names one, and never the name of a
// call. An engine of 0.1.0 says it after its bound in milliseconds.
function cutOf({ subject = '' }: Failure): string {
    const [first = '', older] = subject.split(' ms: ');
    const said = older ?? (/ (?:answered|did not answer) /u.test(first) ? first : undefined);
    const waited = said?.replaceAll('`', '');
    return `The engine did not finish the read in time${waited === undefined ? '' : `: ${waited}`}.`;
}

// invariant: stopping the request silences even a synchronous reply during hang-up.
function channel(link: Link, asked: Request, options: Options) {
    let closed = false;
    let hang: (() => void) | undefined;
    function open(receive: (told: Told) => void, expire: (said: string) => void) {
        let first = options.quiet !== true && !acts(asked);
        const hear = (heard: Heard) => {
            if (closed) {
                return;
            }
            const told = parsed(heard, options.stream, options.operated);
            if (!told || options.accept?.(told) === false) {
                return;
            }
            if (first && told.kind === 'failure' && told.failure.code === refusals.readTimeout) {
                expire(cutOf(told.failure));
                return;
            }
            first = false;
            receive(told);
            // invariant: a line this window cannot read came from an engine that lives.
            if (told.kind === 'absent' || (told.kind === 'lost' && heard.kind !== 'line')) {
                link.waits?.broke(link.timer);
            }
        };
        hang = link.transport[OPEN](asked.call, asked.input, hear, asked.word);
        if (closed) {
            close();
        }
    }
    function close() {
        closed = true;
        hang?.();
        hang = undefined;
    }
    return { open, close };
}
