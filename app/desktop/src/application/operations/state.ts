import { product } from '../gateway/shell.ts';

/**
 * What a step of an operation measured, as its source gave it: a whole percent and the size it is of, bytes counted
 * of a total when one is known, or a count of known steps. A step whose source gives no number carries none.
 */
export type Measure =
    | { readonly done: number; readonly kind: 'bytes'; readonly total?: number }
    | { readonly done: number; readonly kind: 'count'; readonly total: number }
    | { readonly kind: 'percent'; readonly size?: number; readonly value: number };

/** One step of an operation, by its name and where it stands, with its last measure when its source gave one. */
export type OperationStep = {
    readonly measure?: Measure;
    readonly name: string;
    readonly state: string;
};

/**
 * An act that lasts, as the engine tells it on its feed (LONG-ACTIONS section 3.3): its random `id`, its `call`, the
 * `target` it holds by kind and name, its `label`, where it stands, its steps, when it `started` and `ended`, the code
 * of the `failure` it ended on and what the engine `said` of it in the window's words, and whether it is `cancellable`.
 */
export type Operation = {
    readonly by: string;
    readonly call: string;
    readonly cancellable: boolean;
    readonly ended?: number;
    readonly failure?: string;
    readonly id: string;
    readonly label: string;
    readonly said?: string;
    readonly started: number;
    readonly state: string;
    readonly steps: readonly OperationStep[];
    readonly target: { readonly kind: string; readonly name: string };
};

/**
 * What the feed of the operations tells the window: every operation the engine `listed`, one that `changed`, the
 * engine's words of why one `failed` as its own asking heard them, the name the owner typed for one this window
 * `named`, or one the owner `dismissed`.
 */
export type Fed =
    | { readonly id: string; readonly kind: 'dismissed' }
    | { readonly id: string; readonly kind: 'failed'; readonly why: string }
    | { readonly id: string; readonly kind: 'named'; readonly name: string }
    | { readonly kind: 'changed'; readonly operation: Operation }
    | { readonly kind: 'listed'; readonly operations: readonly Operation[] };

/**
 * The window's store of the operations: each one the engine told, in the order it was first told, the ones that ended
 * while this window watched, the engine's words of a failure by id, the names the owner typed by id, and the ones the
 * owner dismissed.
 */
export type Operations = {
    readonly all: readonly Operation[];
    readonly dismissed: ReadonlySet<string>;
    readonly ended: ReadonlySet<string>;
    readonly named: ReadonlyMap<string, string>;
    readonly why: ReadonlyMap<string, string>;
};

export const NO_OPERATIONS: Operations = {
    all: [],
    dismissed: new Set(),
    ended: new Set(),
    named: new Map(),
    why: new Map(),
};

// value: the states of an operation that has not ended.
const UNENDED: ReadonlySet<string> = new Set(['cancelling', 'queued', 'running']);

/** Whether an operation has not ended: queued, running or being cancelled. */
export function unended(operation: Operation): boolean {
    return UNENDED.has(operation.state);
}

function added(to: ReadonlySet<string>, id: string): ReadonlySet<string> {
    return new Set([...to, id]);
}

// invariant: an operation told again replaces the one of its id where it stood; one never told before comes last.
function placedIn(all: readonly Operation[], operation: Operation): readonly Operation[] {
    return all.some((one) => one.id === operation.id)
        ? all.map((one) => (one.id === operation.id ? operation : one))
        : [...all, operation];
}

// invariant: the feed is the engine's word: a list replaces every operation held, and a change replaces the one of its
// invariant: id or adds it; an operation that ended while watched is kept for the session; an operation told older than
// invariant: the one held, an ended one before it ended or a running one before it ran, never undoes it.
export function heard(operations: Operations, fed: Fed): Operations {
    switch (fed.kind) {
        case 'listed': {
            return { ...operations, all: fed.operations };
        }
        case 'changed': {
            const { operation } = fed;
            const held = operations.all.find((one) => one.id === operation.id);
            if (held !== undefined && !unended(held) && unended(operation)) {
                return operations;
            }
            if (refusedUnclaimed(operation)) {
                return {
                    ...operations,
                    all: operations.all.filter((one) => one.id !== operation.id),
                };
            }
            return {
                ...operations,
                all: placedIn(operations.all, operation),
                ended: unended(operation)
                    ? operations.ended
                    : added(operations.ended, operation.id),
            };
        }
        case 'failed': {
            return { ...operations, why: new Map([...operations.why, [fed.id, fed.why]]) };
        }
        case 'named': {
            return { ...operations, named: new Map([...operations.named, [fed.id, fed.name]]) };
        }
        case 'dismissed': {
            return { ...operations, dismissed: added(operations.dismissed, fed.id) };
        }
    }
}

/** The operations that have not ended, in the order they were told. */
export function running(operations: Operations): readonly Operation[] {
    return operations.all.filter((one) => unended(one));
}

/**
 * The operations the tray lists: every one that has not ended, then each that ended while this window watched it, the
 * most recent last; none the owner dismissed.
 */
export function shown(operations: Operations): readonly Operation[] {
    return operations.all.filter(
        (one) =>
            !operations.dismissed.has(one.id) && (unended(one) || operations.ended.has(one.id)),
    );
}

// value: the call that makes a machine, whose machine is drawn before the engine lists it.
export const MAKE = 'machines.create';

// value: whether an operation is a make refused before its claim named its machine: the engine keeps nothing of it, and
// its asker heard why in its sheet (LA-L4 read finding 5).
function refusedUnclaimed(operation: Operation): boolean {
    return (
        operation.call === MAKE &&
        operation.target.kind === 'machine' &&
        operation.target.name === '' &&
        operation.state === 'failed'
    );
}

// value: the endings a place keeps drawing until the owner dismisses them: a failure and an interruption.
const KEPT: ReadonlySet<string> = new Set(['failed', 'interrupted']);

// invariant: a place draws an operation while it runs, and one that failed or was interrupted until it is dismissed;
// invariant: one done or cancelled leaves its place, which reads itself again.
function drawn(operations: Operations, operation: Operation): boolean {
    return (
        unended(operation) || (KEPT.has(operation.state) && !operations.dismissed.has(operation.id))
    );
}

/**
 * The machines being made, by the operations that make them: the most recent make of each machine by its id, when it
 * runs, or failed and is not dismissed. A later make replaces an earlier one before either is drawn, so a make that
 * failed never draws on the machine a later make made.
 */
export function making(operations: Operations): readonly Operation[] {
    // invariant: the operations are held in the order the engine last told them, so a later make of a machine comes
    // invariant: after an earlier one that ended.
    const latest = new Map<string, Operation>();
    for (const one of operations.all) {
        if (one.call === MAKE && one.target.kind === 'machine' && one.target.name !== '') {
            latest.set(one.target.name, one);
        }
    }
    return [...latest.values()].filter((one) => drawn(operations, one));
}

/**
 * The page an operation is drawn in, by its target: a machine's own page, the page of the images for an image, none for
 * the host. `images` is the name of the window's page of the images.
 */
export function placeOf(operation: Operation, images: string): string | undefined {
    if (operation.target.kind === 'machine' && operation.target.name !== '') {
        return `machine/${operation.target.name}`;
    }
    return operation.target.kind === 'image' ? images : undefined;
}

/**
 * The operations drawn on a page: those whose place is that page or holds it, and, on the Overview of the machines,
 * every machine being made, so it is drawn in the list of machines before the engine lists it.
 */
export function onPage(
    operations: Operations,
    page: string,
    places: { readonly images: string; readonly overview: string },
): readonly Operation[] {
    return operations.all.filter((one) => {
        if (!drawn(operations, one)) {
            return false;
        }
        if (page === places.overview) {
            return one.call === MAKE;
        }
        const place = placeOf(one, places.images);
        return place !== undefined && (page === place || page.startsWith(`${place}/`));
    });
}

/**
 * Where an operation stands, in the window's words: the step that runs as its place in the steps (`step 2 of 3`), none
 * when it declares no steps; and how it ended, a restart said of the app named `app`.
 */
export function standing(operation: Operation, why?: string, app: string = product): string {
    switch (operation.state) {
        case 'queued': {
            return 'Waiting for its turn';
        }
        case 'cancelling': {
            return 'Cancelling';
        }
        case 'done': {
            return 'Done';
        }
        case 'cancelled': {
            return 'Cancelled';
        }
        case 'interrupted': {
            return `Stopped when ${app} restarted`;
        }
        case 'failed': {
            return why === undefined ? 'It failed: the journal says why' : `It failed: ${why}`;
        }
        default: {
            const at = operation.steps.findIndex((step) => step.state === 'running');
            return at === -1
                ? 'Running'
                : `Step ${String(at + 1)} of ${String(operation.steps.length)}`;
        }
    }
}

/** Why an operation failed: the words this window heard, else the ones the engine kept with it (LA-L8 F5). */
export function whyOf(operations: Operations, id: string): string | undefined {
    return operations.why.get(id) ?? operations.all.find((one) => one.id === id)?.said;
}

/**
 * What the row of a machine whose make ended without it says (LONG-ACTIONS section 5.2: "Not made: <why>"): the
 * engine's words of its failure, or where they are when unheard, or the restart of the app `app` that stopped it.
 */
export function notMade(operation: Operation, why?: string, app: string = product): string {
    if (operation.state === 'interrupted') {
        return `Not made: ${app} restarted while it was being made`;
    }
    return `Not made: ${why ?? 'the journal says why'}`;
}

/**
 * The share of its work a step measured, from 0 to 100, only from the measure its source gave: none for a step with
 * no measure, or one whose total is not known.
 */
export function measured(step: OperationStep | undefined): number | undefined {
    const measure = step?.measure;
    if (measure === undefined) {
        return undefined;
    }
    if (measure.kind === 'percent') {
        return Math.min(100, Math.max(0, Math.round(measure.value)));
    }
    if (measure.total === undefined || measure.total <= 0) {
        return undefined;
    }
    return Math.min(100, Math.max(0, Math.round((measure.done / measure.total) * 100)));
}
