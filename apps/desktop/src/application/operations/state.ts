/**
 * What a step of an operation measured, as its source gave it: a whole percent and the size it is of, bytes counted
 * of a total when one is known, or a count of known steps. A step whose source gives no number carries none.
 */
export type Measure =
    | { readonly done: number; readonly kind: 'bytes'; readonly total?: number }
    | { readonly done: number; readonly kind: 'count'; readonly total: number }
    | { readonly kind: 'percent'; readonly size?: number; readonly value: number };

/** The page a service asks a person to open while its sign-in waits for them, and the code to give it when it has one. */
export type Page = { readonly address: string; readonly code?: string };

/**
 * One step of an operation, by its name and where it stands, with its last measure when its source gave one, and what
 * it shows the person it waits for, told while it waits, on the engine's own socket alone.
 */
export type OperationStep = {
    readonly measure?: Measure;
    readonly name: string;
    readonly shown?: Page;
    readonly state: string;
};

/**
 * An act that lasts, as the engine tells it on its feed: its random `id`, its `call`, the
 * `target` it holds by kind and name, its `label`, where it stands, its steps, when it `started` and `ended`, the code
 * of the `failure` it ended on and what the engine `said` of it in the window's words, whether it is `cancellable`, and
 * which `part` of its call it does: `whole`, or the names it was asked alone.
 */
export type Operation = {
    readonly by: string;
    readonly call: string;
    readonly cancellable: boolean;
    readonly ended?: number;
    readonly failure?: string;
    readonly id: string;
    readonly label: string;
    readonly part?: string;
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
