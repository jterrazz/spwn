import { api } from '@spwn/core/extension/display';
import type { Asked, ListedPage, Navigation, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Call,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Operation } from '../../../application/operations/state.ts';
import { operationOf } from './operation.ts';
import { fedOf } from './operations.ts';
import { plannedOf } from './planned.ts';
import { refusedOf } from './refused.ts';
import { done, named, NAMING, unmade, UNSAVED } from './said.ts';
import { unreadTree, why } from './unread.ts';
import { heardOnce, once, watched } from './watched.ts';
import type { Link, Timer, Told, Transport, Word } from './watched.ts';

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

// value: what the engine said of this desktop when it was told the extension API the desktop speaks: compatible;
// value: incompatible, in the engine's own sentence; or why its verdict could not be read.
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

// value: the states a read of a page is in, as the engine writes them.
const STATES = new Set(['absent', 'loading', 'read', 'unanswered', 'unread']);

function isRead(value: unknown): value is PageRead {
    if (!isObject(value) || typeof value.state !== 'string' || !STATES.has(value.state)) {
        return false;
    }
    return (
        value.state !== 'read' || (isObject(value.document) && Array.isArray(value.document.blocks))
    );
}

function isNavigation(value: unknown): value is Navigation<Space> {
    return (
        isObject(value) &&
        Array.isArray(value.agent) &&
        Array.isArray(value.machine) &&
        Array.isArray(value.os)
    );
}

function isListed(value: unknown): value is ListedPage {
    return isObject(value) && typeof value.page === 'string' && typeof value.title === 'string';
}

// value: the asked of a page as the call `pages.read` takes it: its name, and the span and the scope picked.
function input(page: string, asked: Asked): Readonly<Record<string, unknown>> {
    return {
        page,
        ...(asked.span === undefined ? {} : { span: asked.span }),
        ...(asked.scope === undefined ? {} : { scope: asked.scope }),
    };
}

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

// value: the line of the engine, said once each time it changes: its status, and the engine's verdict on the
// value: extension API this desktop speaks, which it is told first.
function following(link: Link, heard: (line: EngineLine) => void): () => void {
    let status: EngineLine = { state: 'connecting' };
    let verdict: undefined | Verdict;
    let said = '';
    const say = (): void => {
        const line = judged(status, verdict);
        const written = JSON.stringify(line);
        if (written !== said) {
            said = written;
            heard(line);
        }
    };
    say();
    const stops = [
        watched(link, 'engine.judge', { api: String(api) }, (told) => {
            verdict = verdictOf(told) ?? verdict;
            say();
        }),
        watched(link, 'engine.status', {}, (told) => {
            status = lineOf(told);
            say();
        }),
    ];
    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

// value: a page, loading until the engine first answers it; then each document it answers, the last one kept while
// value: the engine cannot be read, and unread, with why, while it was never read. A document the engine gave no
// value: instant for is dated with the instant the window heard it, live and kept alike, so a page always says when
// value: it was read.
function reading(
    link: Link,
    asked: Readonly<Record<string, unknown>>,
    heard: (read: PageRead) => void,
): () => void {
    let last: PageRead | undefined;
    heard({ state: 'loading' });
    return watched(link, 'pages.read', asked, (told) => {
        if (told.kind === 'answer' && isRead(told.answer)) {
            const { answer } = told;
            const { now } = link.timer;
            last =
                answer.state === 'read' && answer.at === undefined && now !== undefined
                    ? { ...answer, at: now().toISOString() }
                    : answer;
            heard(last);
            return;
        }
        if (last?.state === 'read') {
            heard({ ...last, kept: true });
            return;
        }
        heard(
            told.kind === 'failure'
                ? { marked: told.failure.code, state: 'unread', why: told.failure.when }
                : { state: 'unread', why: why(told, 'a page') },
        );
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
function namedOf(answer: unknown): Acted {
    const name = isObject(answer) && typeof answer.name === 'string' ? answer.name : '';
    return name === '' ? { state: 'refused', why: UNSAVED } : { says: named(name), state: 'done' };
}

// value: the codes of an act the owner cancelled, before it ran or while it ran, and what the window says of either: the
// value: cancel did what was asked, so it is never told as a refusal (LA-L8 F5).
const CANCELLED: ReadonlySet<string> = new Set(['engine.cancelled', 'engine.cancelled-queued']);
const CANCELLED_SAYS = 'Cancelled, as you asked: nothing of it was kept.';

// value: what a call became, as the engine told it: done, in the window's words; a cancel the owner asked, in plain
// value: words; refused, in the window's sentence and what it is about; or not made, when no engine answered it.
function outcomeOf(call: Call, told: Told): Acted {
    switch (told.kind) {
        case 'answer': {
            return call.call === NAMING
                ? namedOf(told.answer)
                : { says: done(call), state: 'done' };
        }
        case 'failure': {
            if (CANCELLED.has(told.failure.code)) {
                return { says: CANCELLED_SAYS, state: 'done' };
            }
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
    transport: Transport,
    call: Call,
    begun: ((operation: Operation) => void) | undefined,
): Promise<Told> {
    let told = false;
    return await new Promise((resolve) => {
        heardOnce(
            transport,
            { call: call.call, input: call.arguments, word: wordOf(call) },
            resolve,
            (value) => {
                const operation = operationOf(value);
                if (operation !== undefined && !told) {
                    told = true;
                    begun?.(operation);
                }
            },
        );
    });
}

/**
 * The engine of this tree, asked through its socket by the process of the desktop: its line is `engine.status`, under
 * the verdict `engine.judge` answers on the extension API this desktop speaks, and the gateway's other reads are `navigation.read`, `pages.list` and
 * `pages.read`, each watched; a page read before keeps its document, said kept, while the engine cannot be read, and
 * a page never read is unread, with why. A call a document declares is asked once, with its target and the word the
 * owner gave, and what it became is the engine's; the plan a call would carry is asked once, as a read.
 */
export function nextEngine(transport: Transport, timer: Timer): Engine {
    const link = { timer, transport };
    return {
        act: async (call, begun) => outcomeOf(call, await acked(transport, call, begun)),
        follow: (heard) => following(link, heard),
        operations: (heard) => fedOf(link, heard),
        list: (heard) =>
            watched(link, 'pages.list', {}, (told) => {
                const pages =
                    told.kind === 'answer' && isObject(told.answer) ? told.answer.pages : undefined;
                if (Array.isArray(pages) && pages.every(isListed)) {
                    heard(pages);
                }
            }),
        navigate: (heard) => {
            let read = false;
            return watched(link, 'navigation.read', {}, (told) => {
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
            });
        },
        plan: async (call) => plannedOf(await once(transport, call.call, call.arguments, {})),
        read: (page, asked, heard) => reading(link, input(page, asked), heard),
    };
}
