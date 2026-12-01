import type { Ran } from '../engine/system/child.js';
import type { Declaration, Document } from '../kernel/call.js';
import type { Asked } from '../kernel/confirmation.js';

export { type Declaration, type Document, text } from '../kernel/call.js';
export { type Asked } from '../kernel/confirmation.js';
export { because, type Mode, of } from '../kernel/failure.js';
export { type Ran } from '../engine/system/child.js';

export const ThisMac = 'This Mac';

// value: what the released Spwn still holds on a machine, as the engine hands it: whether it runs the machine's
// tailnet doors, and the labels of its jobs by their opening.
export type Released = {
    readonly labels: readonly string[];
    owns: (label: string) => boolean;
    readonly tailnet: boolean;
};

// value: the handle of one machine, the only thing an extension acts through.
export type Machine = {
    installed: (path: string) => Promise<boolean>;
    readonly name: string;
    read: (folder: string, name: string) => Promise<Uint8Array>;
    released: () => Released;
    remove: (folder: string, name: string) => Promise<void>;
    run: (asked: Asked, ...command: string[]) => Promise<Ran>;
};

export type Call = {
    readonly declared: Declaration<unknown>;
    run: (asked: Asked, machine: Machine, input: Document) => Promise<unknown>;
};

export type Command = {
    readonly call: string;
    readonly far?: boolean;
    readonly names?: boolean;
    readonly plans?: boolean;
};

export type Extension = {
    readonly calls: readonly Call[];
    readonly commands: readonly Command[];
    readonly name: string;
    readonly summary: string;
};

export function bound<Out>(
    declared: Declaration<Out>,
    run: (asked: Asked, machine: Machine, input: Document) => Promise<Out>,
): Call {
    return { declared, run };
}

// invariant: a label is the released Spwn's when it opens with one of the openings the engine hands, in any case of
// its letters.
export function released(labels: readonly string[], tailnet: boolean): Released {
    return {
        labels,
        owns: (label: string): boolean =>
            labels.some((opening) => label.toLowerCase().startsWith(opening.toLowerCase())),
        tailnet,
    };
}
