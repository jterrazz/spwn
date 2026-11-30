import type { Asked, ListedPage, Navigation, PageRead } from '@spwn/extension';

import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';
import { watched } from './watched.ts';
import type { Timer, Told, Transport } from './watched.ts';

// value: what the adapter says of a call a document declares: this build reads the engine of this tree and makes no
// value: call of it yet.
const UNMADE = 'This build only reads the engine of Spwn: the call was not made.';

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// invariant: the engine is running while it answers its status, by the process that answers, since its status
// invariant: names no version; absent while nobody answers at its socket; and unread when it answers in words or lines
// invariant: this desktop cannot read.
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
                ? { state: 'running', version: `process ${String(pid)}` }
                : { said: 'the engine answered a status with no process', state: 'unread' };
        }
    }
}

function why(told: Told): string {
    switch (told.kind) {
        case 'answer': {
            return 'the engine answered a tree this desktop cannot read';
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
    return isObject(value) && typeof value.state === 'string' && STATES.has(value.state);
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

/**
 * The engine of this tree, asked through its socket by the process of the desktop: the gateway's four reads are its
 * calls, `engine.status`, `navigation.read`, `pages.list` and `pages.read`, each watched; a page read before keeps
 * its document, said kept, while the engine cannot be read. A call a document declares is not made.
 */
export function nextEngine(transport: Transport, timer: Timer): Engine {
    const link = { timer, transport };
    return {
        act: async () => await Promise.resolve({ state: 'refused', why: UNMADE }),
        follow: (heard) => {
            heard({ state: 'connecting' });
            return watched(link, 'engine.status', {}, (told) => {
                heard(lineOf(told));
            });
        },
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
                        machine: [{ entries: [], title: 'Machines', unread: { why: why(told) } }],
                        os: [],
                    });
                }
            });
        },
        read: (page, asked, heard) => {
            let last: PageRead | undefined;
            heard({ state: 'loading' });
            return watched(link, 'pages.read', input(page, asked), (told) => {
                if (told.kind === 'answer' && isRead(told.answer)) {
                    last = told.answer;
                    heard(last);
                    return;
                }
                if (last?.state === 'read') {
                    heard({ ...last, kept: true });
                    return;
                }
                if (told.kind === 'failure') {
                    heard({ marked: told.failure.code, state: 'unread', why: told.failure.when });
                }
            });
        },
    };
}
