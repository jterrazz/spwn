import { api } from '@spwn/core/extension/display';
import type {
    Asked,
    ListedPage,
    Navigation,
    Outcome,
    PageRead,
} from '@spwn/core/extension/display';

import type {
    Call,
    Engine,
    EngineLine,
    Hypervisor,
    HypervisorRead,
    Space,
} from '../../../application/gateway/engine.ts';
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

function why(told: Told, what: string): string {
    switch (told.kind) {
        case 'answer': {
            return `the engine answered ${what} this desktop cannot read`;
        }
        case 'failure': {
            return told.failure.when;
        }
        default: {
            return told.said;
        }
    }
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
// value: the engine cannot be read, and unread, with why, while it was never read.
function reading(
    link: Link,
    asked: Readonly<Record<string, unknown>>,
    heard: (read: PageRead) => void,
): () => void {
    let last: PageRead | undefined;
    heard({ state: 'loading' });
    return watched(link, 'pages.read', asked, (told) => {
        if (told.kind === 'answer' && isRead(told.answer)) {
            last = told.answer;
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

// value: what a call became, as the engine told it: done, said by the call and what it was made on; refused, in the
// value: engine's sentence and what it is about; or not made, when no engine answered it.
function outcomeOf(call: Call, told: Told): Outcome {
    const on = call.target === undefined ? '' : ` on ${call.target}`;
    switch (told.kind) {
        case 'answer': {
            return { says: `${call.call}${on}: done`, state: 'done' };
        }
        case 'failure': {
            const { subject, when } = told.failure;
            return { state: 'refused', why: subject === undefined ? when : `${when}: ${subject}` };
        }
        default: {
            return { state: 'refused', why: `${call.call}${on} was not made: ${told.said}` };
        }
    }
}

// value: the words a hypervisor's trust is said in, as the engine says them.
const TRUSTS = ['not-placed', 'not-read', 'trusted', 'untrusted'] as const;

// value: a version as the engine says one: one to four numbers joined by dots.
const VERSION = /^\d{1,6}(?:\.\d{1,6}){0,3}$/u;

function trustOf(value: unknown): Hypervisor['trust'] | undefined {
    return TRUSTS.find((one) => one === value);
}

// invariant: a hypervisor is drawn only from an answer whose name is a text, whose trust is one of its words and whose
// version, when it says one, is a version; anything else is none, never a guess.
function hypervisorIn(told: Told): Hypervisor | undefined {
    if (told.kind !== 'answer' || !isObject(told.answer)) {
        return undefined;
    }
    const { name, trust, version } = told.answer;
    const read = trustOf(trust);
    if (typeof name !== 'string' || name === '' || read === undefined) {
        return undefined;
    }
    if (version === undefined) {
        return { name, trust: read };
    }
    return typeof version === 'string' && VERSION.test(version)
        ? { name, trust: read, version }
        : undefined;
}

/**
 * The hypervisor in use, asked of the engine of this tree once each time it is read, by `hypervisor.show`, a read with
 * no input and no word; none while the engine is absent, refuses, or answers what this desktop cannot read.
 */
export function hypervisorOf(transport: Transport): HypervisorRead {
    return (heard) =>
        heardOnce(transport, { call: 'hypervisor.show', input: {}, word: {} }, (told) => {
            heard(hypervisorIn(told));
        });
}

/**
 * The engine of this tree, asked through its socket by the process of the desktop: its line is `engine.status`, under
 * the verdict `engine.judge` answers on the extension API this desktop speaks, and the gateway's other reads are `navigation.read`, `pages.list` and
 * `pages.read`, each watched; a page read before keeps its document, said kept, while the engine cannot be read, and
 * a page never read is unread, with why. A call a document declares is asked once, with its target and the word the
 * owner gave, and what it became is the engine's.
 */
export function nextEngine(transport: Transport, timer: Timer): Engine {
    const link = { timer, transport };
    return {
        act: async (call) =>
            outcomeOf(call, await once(transport, call.call, call.arguments, wordOf(call))),
        follow: (heard) => following(link, heard),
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
                                unread: { why: why(told, 'a tree') },
                            },
                        ],
                        os: [],
                    });
                }
            });
        },
        read: (page, asked, heard) => reading(link, input(page, asked), heard),
    };
}
