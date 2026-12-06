import type { Fed, Operation } from '../../../application/operations/state.ts';
import { operationOf } from './operation.ts';
import { FIRST_BREAK, heardOnce, NEXT_BREAK } from './watched.ts';
import type { Heard, Link } from './watched.ts';

// value: the calls of the feed of the operations (LONG-ACTIONS section 3.5): the list, then the watch of every change.
export const LIST = 'operations.list';
export const WATCH = 'operations.watch';

// value: what is hung up before anything was asked: nothing.
const nothing = (): undefined => undefined;

// value: the operations a list answered, each read whole; none when the answer is not a list of them.
function listedOf(answer: unknown): readonly Operation[] | undefined {
    const operations: unknown =
        typeof answer === 'object' && answer !== null
            ? Reflect.get(answer, 'operations')
            : undefined;
    if (!Array.isArray(operations)) {
        return undefined;
    }
    return operations.flatMap((one) => {
        const read = operationOf(one);
        return read === undefined ? [] : [read];
    });
}

// value: what a line the watch tells is: the watch broke, by the engine gone or a failure or a line no reader reads;
// value: the operation of its document; or nothing to read, a document that is no operation among them.
function watchedOf(heard: Heard): 'broke' | Operation | undefined {
    if (heard.kind !== 'line') {
        return 'broke';
    }
    try {
        const value: unknown = JSON.parse(heard.line);
        if (
            typeof value !== 'object' ||
            value === null ||
            'failure' in value ||
            'answer' in value
        ) {
            return 'broke';
        }
        return 'each' in value ? operationOf(value.each) : undefined;
    } catch {
        return 'broke';
    }
}

/**
 * The one feed of the operations the window holds for its whole life (LONG-ACTIONS section 4): it starts from
 * `operations.list`, told as `listed`, then holds `operations.watch`, each operation it tells told as `changed`. A
 * break, nobody answering, the call lost or ended, is opened again after `FIRST_BREAK`, and after `NEXT_BREAK` on a
 * break that follows a break with no answer between them, from the list again, so a reload or a restart of the engine
 * is drawn from what the engine holds. What it returns stops it and hangs up what it asks.
 */
export function fedOf({ timer, transport }: Link, heard: (fed: Fed) => void): () => void {
    let [stopped, broken] = [false, 0];
    let listing: () => void = nothing;
    let watching: () => void = nothing;
    let wait: () => void = nothing;
    function broke(): void {
        listing();
        watching();
        if (!stopped) {
            broken += 1;
            wait = timer.after(broken === 1 ? FIRST_BREAK : NEXT_BREAK, open);
        }
    }
    function watch(): void {
        let ended = false;
        watching = transport(WATCH, {}, (told) => {
            const read = stopped || ended ? undefined : watchedOf(told);
            if (read === 'broke') {
                ended = true;
                broke();
            } else if (read !== undefined) {
                broken = 0;
                heard({ kind: 'changed', operation: read });
            }
        });
    }
    function open(): void {
        listing = heardOnce(transport, { call: LIST, input: {}, word: {} }, (told) => {
            const listed = told.kind === 'answer' ? listedOf(told.answer) : undefined;
            if (stopped) {
                return;
            }
            if (listed === undefined) {
                broke();
                return;
            }
            broken = 0;
            heard({ kind: 'listed', operations: listed });
            watch();
        });
    }
    open();
    return () => {
        stopped = true;
        wait();
        listing();
        watching();
    };
}
