import { mark } from '@spwn/core/extension/display';
import type { Navigation, PageRead } from '@spwn/core/extension/display';

import type { Follow, Pending } from '../../../application/fleet/read.ts';
import type {
    Acted,
    Call,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Operation } from '../../../application/operations/state.ts';
import { once } from './deadline.ts';
import type { Line } from './deadline.ts';
import { operationOf } from './operation.ts';
import { fedOf } from './operations.ts';
import { plannedOf } from './planned.ts';
import { refusedOf } from './refused.ts';
import { done, named, NAMING, unmade, UNSAVED } from './said.ts';
import { waitsOf } from './transport.ts';
import { unreadTree } from './unread.ts';
import { LINE_EVERY, TREE_EVERY, watched } from './watch.ts';
import type { Acts, Link, Timer, Told, Word } from './watched.ts';

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// invariant: the engine is running while it answers its status with the process that answers, and its status names
// invariant: no version, so none is said; absent while nobody answers at its socket; and unread when it answers in
// invariant: words or lines this desktop cannot read.
function lineOf(told: Told): EngineLine {
    switch (told.kind) {
        case 'absent': {
            return { at: told.at, state: 'absent' };
        }
        case 'lost': {
            return { said: told.said, state: 'unread' };
        }
        case 'failure': {
            return { said: told.failure.when, state: 'unread' };
        }
        case 'answer': {
            const pid = isObject(told.answer) ? told.answer.pid : undefined;
            return typeof pid === 'number'
                ? { state: 'running' }
                : { said: 'the engine answered a status with no process', state: 'unread' };
        }
    }
}

// value: what the engine said of this desktop when it was handed the mark of the extension surface the desktop is
// value: built against: compatible; incompatible, in the engine's own sentence; or why its verdict could not be read.
type Verdict =
    | { readonly said: string; readonly state: 'incompatible' }
    | { readonly said: string; readonly state: 'unread' }
    | { readonly state: 'compatible' };

// invariant: an engine that runs is read only once it judged this desktop compatible: until it gave its verdict, it
// invariant: is judging; an incompatible verdict is drawn as the engine gave it. The desktop judges nothing.
function judged(status: EngineLine, verdict: undefined | Verdict): EngineLine {
    if (status.state !== 'running') {
        return status;
    }
    if (verdict === undefined) {
        return { state: 'judging' };
    }
    return verdict.state === 'compatible' ? status : verdict;
}

function isNavigation(value: unknown): value is Navigation<Space> {
    return (
        isObject(value) &&
        Array.isArray(value.agent) &&
        Array.isArray(value.machine) &&
        Array.isArray(value.os)
    );
}

// value: what a page of the engine answers in this window, which draws its pages from the fleet's reads and asks the
// value: engine for none: the process lets neither `pages.read` nor `pages.list` through (`next.rs`, `ASKED`).
const NO_PAGE: PageRead = { state: 'unread', why: 'this window reads no page of the engine' };

const nothing = (): undefined => undefined;

// value: the verdict `engine.judge` answers, as a shape: the engine's words carried as they are; a refusal in the
// value: engine's words; nothing while the engine cannot be reached, the last verdict kept.
function verdictOf(told: Told): undefined | Verdict {
    if (told.kind === 'failure') {
        return { said: told.failure.when, state: 'unread' };
    }
    if (told.kind !== 'answer') {
        return undefined;
    }
    const answer = isObject(told.answer) ? told.answer : {};
    if (answer.compatible === true) {
        return { state: 'compatible' };
    }
    return answer.compatible === false && typeof answer.says === 'string'
        ? { said: answer.says, state: 'incompatible' }
        : { said: 'the engine answered a verdict this desktop cannot read', state: 'unread' };
}

// invariant: readiness requires two current answers. Neither poll can clear the other's wait.
export function engineLine(link: Link): Follow<EngineLine> {
    return (heard) => {
        let status: EngineLine = { state: 'connecting' };
        let verdict: undefined | Verdict;
        const pending = new Map<string, Pending>();
        let said = '';
        const say = () => {
            const { value: slow } = pending.values().next();
            const value = judged(status, verdict);
            // invariant: unchanged absence leaves the shell's refusal clock alone. Recovery always emits.
            const written = slow ? '' : JSON.stringify(value);
            if (written !== '' && written === said) {
                return;
            }
            said = written;
            heard(
                slow ?? {
                    kind: 'read',
                    value,
                    kept: false,
                    at: link.timer.now?.().getTime() ?? Date.now(),
                },
            );
        };
        function poll(
            call: string,
            input: Readonly<Record<string, unknown>>,
            update: (told: Told) => void,
        ) {
            const answer = (told: Told) => {
                pending.delete(call);
                update(told);
                say();
            };
            const report = (read: Pending) => {
                if (read.retry) {
                    pending.set(call, read);
                    say();
                }
            };
            return watched(link, { call, input }, answer, {
                every: LINE_EVERY,
                poll: true,
                report,
            });
        }
        say();
        const judge = poll('engine.judge', { mark }, (told) => {
            verdict = verdictOf(told);
        });
        const check = poll('engine.status', {}, (told) => {
            status = lineOf(told);
        });
        return () => {
            judge();
            check();
        };
    };
}

function following(link: Link, heard: (line: EngineLine) => void) {
    return engineLine(link)((read) => {
        if (read.kind === 'read') {
            heard(read.value);
        } else {
            heard({
                state: 'unread',
                said: read.kind === 'unread' ? read.said : 'Waiting for the engine.',
            });
        }
    });
}

// invariant: what a call is made on is its target alone, and the owner's answer is its word, the yes or the name
// invariant: typed; the engine holds the name against the target, or against the argument it was typed for.
function wordOf(call: Call): Word {
    return {
        ...(call.target === undefined ? {} : { target: call.target }),
        ...(call.confirmed.kind === 'yes' ? { confirmed: true } : {}),
        ...(call.confirmed.kind === 'name' ? { typed: call.confirmed.name } : {}),
    };
}

// invariant: the Guide's name step is done only on the name the engine says it kept, which the window says; an answer
// invariant: that holds none is said not saved, never "Done" for nothing (QA-FINAL's R9).
function namedOf(answer: unknown, app: string): Acted {
    const name = isObject(answer) && typeof answer.name === 'string' ? answer.name : '';
    return name === ''
        ? { state: 'refused', why: UNSAVED }
        : { says: named(name, app), state: 'done' };
}

// value: what a call became, as the engine told it: done, in the window's words, in the name of the app the window is
// value: drawn in; refused, in the window's sentence and what it is about; or not made, when no engine answered it.
function outcomeOf(call: Call, told: Told, app: string): Acted {
    switch (told.kind) {
        case 'answer': {
            return call.call === NAMING
                ? namedOf(told.answer, app)
                : { says: done(call, app), state: 'done' };
        }
        case 'failure': {
            const { field, why: said } = refusedOf(told.failure);
            return field !== undefined && Object.hasOwn(call.arguments, field)
                ? { field, state: 'refused', why: said }
                : { state: 'refused', why: said };
        }
        default: {
            return { state: 'refused', why: unmade(call, told.said) };
        }
    }
}

// invariant: a call is asked once, and a call that lasts is acked at its first operation line, told `begun` once
// invariant: (LONG-ACTIONS section 5.1, 2); it stays open for its outcome, which a hang-up would never cancel anyway.
async function acked(
    link: Link,
    call: Call,
    begun: ((operation: Operation) => void) | undefined,
): Promise<Told> {
    let told = false;
    return await once(
        link,
        { call: call.call, input: call.arguments, word: wordOf(call) },
        undefined,
        (value) => {
            const operation = operationOf(value);
            if (operation !== undefined && !told) {
                told = true;
                begun?.(operation);
            }
        },
    );
}

// invariant: navigation and status poll. Plans read once and approved calls never replay.
export function nextEngine(transport: Line, timer: Timer, app: string, acts?: Acts): Engine {
    const link = { timer, transport, waits: waitsOf() };
    return {
        act: async (call, begun) => {
            const told = await acked(link, call, begun);
            acts?.answered(call.call);
            return outcomeOf(call, told, app);
        },
        follow: (heard) => following(link, heard),
        operations: (heard) => fedOf(link, heard),
        list: () => nothing,
        navigate: (heard, pending) => {
            let read = false;
            const tree = (told: Told): void => {
                pending?.(undefined);
                if (told.kind === 'answer' && isNavigation(told.answer)) {
                    read = true;
                    heard(told.answer);
                } else if (!read) {
                    heard({
                        agent: [],
                        machine: [
                            {
                                entries: [],
                                title: 'Machines',
                                unread: {
                                    why: unreadTree(told),
                                },
                            },
                        ],
                        os: [],
                    });
                }
            };
            return watched(link, { call: 'navigation.read', input: {} }, tree, {
                every: TREE_EVERY,
                poll: true,
                report: pending,
                ...(acts === undefined ? {} : { acts }),
            });
        },
        plan: async (call) =>
            plannedOf(await once(link, { call: call.call, input: call.arguments, word: {} })),
        read: (_page, _asked, heard) => {
            heard(NO_PAGE);
            return nothing;
        },
    };
}
