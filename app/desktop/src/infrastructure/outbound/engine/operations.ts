import type { Pending } from '../../../application/fleet/read.ts';
import type { Fed, Operation } from '../../../application/operations/state.ts';
import { request } from './deadline.ts';
import { isObject } from './fleet/asked.ts';
import { operationOf } from './operation.ts';
import { retryAfter } from './watched.ts';
import type { Link, Told } from './watched.ts';

// value: the calls of the feed of the operations (LONG-ACTIONS section 3.5): the list, then the watch of every change.
export const LIST = 'operations.list';
export const WATCH = 'operations.watch';

// value: what is hung up before anything was asked: nothing.
const nothing = (): undefined => undefined;

// value: the operations a list answered, each read whole; none when the answer is not a list of them.
function listedOf(answer: unknown): readonly Operation[] | undefined {
    const rows = isObject(answer) ? answer.operations : undefined;
    return Array.isArray(rows)
        ? rows.map(operationOf).filter((one) => one !== undefined)
        : undefined;
}

function watchedOf(told: Told) {
    return told.kind === 'answer' && told.each ? operationOf(told.answer) : 'broke';
}

// invariant: recovery starts from the list. Only a watch document resets the backoff, so a watch that
// invariant: fails immediately after each successful list cannot reconnect in a tight loop.
export function fedOf(
    link: Link,
    heard: (fed: Fed) => void,
    report?: (read: Pending) => void,
): () => void {
    let broken = 0;
    let listing: () => void = nothing;
    let watching: () => void = nothing;
    let wait: () => void = nothing;
    function broke(): void {
        watching();
        broken += 1;
        wait = link.timer.after(retryAfter(broken), open);
    }
    const change = (told: Told) => {
        const read = watchedOf(told);
        if (read === 'broke') {
            broke();
        } else if (read) {
            broken = 0;
            heard({ kind: 'changed', operation: read });
        }
    };
    const list = (told: Told) => {
        const listed = told.kind === 'answer' ? listedOf(told.answer) : undefined;
        if (!listed) {
            broke();
            return;
        }
        heard({ kind: 'listed', operations: listed });
        watching = request(link, { call: WATCH, input: {} }, change, {
            stream: true,
            quiet: listed.length === 0,
            resumeAfter: 60_000,
            accept: (one) => watchedOf(one) !== undefined,
            report: (read) => {
                if (read.retry) {
                    report?.(read);
                }
            },
        });
    };
    function open(): void {
        listing = request(link, { call: LIST, input: {}, word: {} }, list, {
            report,
            resumeAfter: 60_000,
        });
    }
    open();
    return () => {
        wait();
        listing();
        watching();
    };
}
