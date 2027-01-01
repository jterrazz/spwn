import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: one file of the Library as a composition shows it: where it lies and its sum, whether it may be written, and
// the files it names itself, whole.
export type Held = {
    readonly kind: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly path?: string;
    readonly source: string;
    readonly sum: string;
    readonly summary: string;
    readonly title: string;
    readonly writable: boolean;
};

// value: the file of the Library a name says; a name it does not hold is a failure thrown, in its words.
export type Pieces = (context: Context, name: string) => Promise<Held>;
