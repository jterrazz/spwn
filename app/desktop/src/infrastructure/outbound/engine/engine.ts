import { api } from '@spwn/extension';
import type { Asked, ListedPage, Navigation, PageRead } from '@spwn/extension';

import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';
import { watched } from './watched.ts';
import type { Link, Timer, Told, Transport } from './watched.ts';

// value: what the adapter says of a call a document declares: this build reads the engine of this tree and makes no
// value: call of it yet.
const UNMADE = 'This build only reads the engine of Spwn: the call was not made.';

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

// invariant: an engine that runs is read only under the API this desktop is written for, the one it answers
// invariant: `extensions.list` under: until it said it, it is judged; under another, it is incompatible, the older side
// invariant: named; a refusal of the list is said in the engine's words.
function judged(status: EngineLine, speaks: number | string | undefined): EngineLine {
    if (status.state !== 'running') {
        return status;
    }
    if (speaks === undefined) {
        return { state: 'judging' };
    }
    if (typeof speaks === 'string') {
        return { said: speaks, state: 'unread' };
    }
    if (speaks === api) {
        return status;
    }
    return { older: speaks < api ? 'engine' : 'desktop', reads: api, state: 'incompatible' };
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

function isNavigation(value: unknown): value is Navigation {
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

// value: what the engine says of the API it is written for, as `extensions.list` answers it: its number, or why it
// value: could not be read.
function spoken(told: Told): number | string | undefined {
    const given = told.kind === 'answer' && isObject(told.answer) ? told.answer.api : undefined;
    if (typeof given === 'number') {
        return given;
    }
    if (told.kind === 'failure') {
        return told.failure.when;
    }
    return told.kind === 'answer'
        ? 'the engine answered a list of its extensions this desktop cannot read'
        : undefined;
}

// value: the line of the engine, said once each time it changes: its status, judged by the API it speaks.
function following(link: Link, heard: (line: EngineLine) => void): () => void {
    let status: EngineLine = { state: 'connecting' };
    let speaks: number | string | undefined;
    let said = '';
    const say = (): void => {
        const line = judged(status, speaks);
        const written = JSON.stringify(line);
        if (written !== said) {
            said = written;
            heard(line);
        }
    };
    say();
    const stops = [
        watched(link, 'engine.status', {}, (told) => {
            status = lineOf(told);
            say();
        }),
        watched(link, 'extensions.list', {}, (told) => {
            speaks = spoken(told) ?? speaks;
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

/**
 * The engine of this tree, asked through its socket by the process of the desktop: its line is `engine.status`,
 * judged by the API `extensions.list` answers, and the gateway's other reads are `navigation.read`, `pages.list` and
 * `pages.read`, each watched; a page read before keeps its document, said kept, while the engine cannot be read, and
 * a page never read is unread, with why. A call a document declares is not made.
 */
export function nextEngine(transport: Transport, timer: Timer): Engine {
    const link = { timer, transport };
    return {
        act: async () => await Promise.resolve({ state: 'refused', why: UNMADE }),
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
