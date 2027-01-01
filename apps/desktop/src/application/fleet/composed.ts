import type { Call } from './model.ts';
import type { Follow } from './read.ts';

// value: a piece of a Machinefile: the name that finds it, the one a person reads, and the source it lives in, which is
// value: empty when the Library does not hold it.
export type Piece = { readonly name: string; readonly source: string; readonly title: string };

// value: a piece as a file lists it: the file that does (`from`), this one or one it builds on; the manager that gives
// value: it when the Library does not (`via`); and why it cannot be read, when it cannot.
export type Part = Piece & {
    readonly from: string;
    readonly problem?: string;
    readonly via?: string;
};

export type PackIn = Part & { readonly plugins: readonly Piece[] };

export type Sizes = {
    readonly cpus?: number;
    readonly disk?: string;
    readonly memory?: string;
};

// value: what is wrong in a file: where, what, and what to write in its place.
export type Fault = { readonly place: string; readonly says: string; readonly write: string };

// value: what a Machinefile is made of, each part beside the file that gives it. `sum` is the mark of the text it was
// value: read from, which a change is held to.
export type Composed = {
    readonly faults: readonly Fault[];
    readonly file: string;
    readonly image?: { readonly from: string; readonly name: string };
    readonly others: readonly { readonly from: string; readonly key: string }[];
    readonly packs: readonly PackIn[];
    readonly parents: readonly string[];
    readonly path?: string;
    readonly plugins: readonly Part[];
    readonly protection?: { readonly from: string; readonly held: boolean };
    readonly scopes?: { readonly from: string; readonly names: readonly string[] };
    readonly size?: Sizes & { readonly from: string };
    readonly sum?: string;
    readonly writable: boolean;
};

// value: the text of a file as it is written, and where.
export type Written = { readonly path: string; readonly text: string };

// value: one line a change writes: what it was, what it is, or both.
export type Line = { readonly is?: string; readonly line: number; readonly was?: string };

// value: what a change does before it is made: its lines, the files and the machines it reaches, and what else the
// value: engine says of it, each with the names it is about.
export type Rewriting = {
    readonly files: readonly string[];
    readonly lines: readonly Line[];
    readonly machines: readonly string[];
    readonly notices: readonly { readonly names: readonly string[]; readonly said: string }[];
};

// value: what the engine answers to a change before it is made: what it would do; nothing, when the file reads so
// value: already; that the list or the size it changes is a parent's; that somebody wrote the file since it was read; or
// value: why it cannot be.
export type Foretold =
    | {
          readonly kind: 'foretold';
          readonly rewriting: Rewriting;
      }
    | {
          readonly kind: 'inherited';
          readonly from: string;
          readonly part: 'packs' | 'plugins' | 'size';
      }
    | { readonly kind: 'meanwhile' }
    | { readonly kind: 'refused'; readonly said: string }
    | { readonly kind: 'same' };

// value: what one machine was let ask of Spwn, and whether the others are kept from changing it.
export type Granted = {
    // value: why it cannot ask Spwn for anything now, in the engine's words.
    readonly door?: string;
    readonly protection: boolean;
    readonly scope?: 'machines:manage' | 'machines:use' | 'unknown';
};

// value: the files of the Library by what they are made of, and a change to one before it is made. Making it is an act
// value: like any other, held to the text that was read.
export type Composing = {
    readonly foretell: (call: Call) => Promise<Foretold>;
    readonly granted: (machine: string) => Follow<Granted>;
    readonly of: (file: string) => Follow<Composed>;
    readonly text: (file: string) => Follow<Written>;
};

export const CHANGE = 'library.change';

// value: what one change asks, by the names of the contract.
export type Edit = Readonly<
    Partial<Record<'add' | 'drop', readonly string[]>> &
        Partial<Record<'cpus' | 'disk' | 'extends' | 'image' | 'memory', string>>
>;

// invariant: a change is held to the text its page was read from, so what somebody else wrote since is never lost.
export const changeOf = (
    { file, sum = '' }: Pick<Composed, 'file' | 'sum'>,
    edit: Edit,
    own = false,
): Call => ({
    inputs: {
        name: file,
        ...edit,
        ...(own ? { own: 'true' } : {}),
        ...(sum === '' ? {} : { seen: sum }),
    },
    name: CHANGE,
});
