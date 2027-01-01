import type { Action } from '../confirmation/confirmation.ts';
import type { Mode } from '../failure/mode.ts';
import type { Wired } from '../schema/schema.ts';
import type { InputOf, Inputs } from './inputs.ts';
import type { Scope } from './opened.ts';
import type { Undone } from './undone.ts';

type PathOf<I extends Inputs> = {
    [K in keyof I]: I[K] extends { readonly path: true } ? true : never;
}[keyof I];

// value: an input that may name a path of the Mac that answers makes `here` part of the declaration's type: a far call
// asked with such an input is refused to every far device before its handler runs, whatever it was paired for and
// whatever word it gives, since a path of a Mac is reached from that Mac alone.
type Here<I extends Inputs> = [PathOf<I>] extends [never]
    ? { readonly here?: (input: InputOf<I>) => boolean }
    : { readonly here: (input: InputOf<I>) => boolean };

// value: what every call states once in its brick's contract, from which the command, its help and the brick's skill
// are derived: `name` is `<brick>.<verb>`, `example` the words after the program's name, and a call `far` a paired Mac
// may ask; one not marked is answered at this Mac alone. `answers` is the document it answers, declared as a value, so
// what two builds compare of the call and the type its handler answers are one declaration. A call that says `secret`
// names a secret of this Mac in its line of the journal, which no other device is ever told. A call for several machines
// says by `undone` which of them its answer did not do: it is answered whole, and the command that asked it fails.
// `scope` says what a machine of this Mac needs to ask it, or that none may.
type Stated<I extends Inputs, Out> = Here<I> & {
    readonly answers: Wired<Out>;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far?: boolean;
    readonly inputs: I;
    readonly name: string;
    readonly scope?: Scope<I, Out>;
    readonly secret?: true;
    readonly summary: string;
    readonly undone?: Undone;
};

// value: how a call that destroys asks its word: `names` the argument typed again after `--confirm`, `word` the word
// typed after it for a call that destroys what no argument names, `when` the input that makes the call ask its word
// only when that input holds the word, and `erases` the switch that, given, makes the word the name of the machine the
// call acts on, typed again after `--confirm`, and refuses `--yes`. `knows` is the input that holds an id whose thing
// a person knows by a name: the name typed is then judged by the call, which alone reads that name.
type Worded = {
    readonly erases?: string;
    readonly knows?: string;
    readonly names?: string;
    readonly when?: string;
    readonly word?: string;
};

type NoWord = {
    readonly confirm?: never;
    readonly erases?: never;
    readonly knows?: never;
    readonly names?: never;
    readonly when?: never;
    readonly word?: never;
};

type Destroys<I extends Inputs> = (input: InputOf<I>) => Action;

// value: how long an act lasts: `operation` is an act that can take longer than about a second, registered as an
// operation and told on the wire by its lines before its answer; an act that says nothing is quick.
type Lasting = { readonly lasts?: 'operation' };

// value: how long the last answer of a read is worth showing: the acts that may change it, each by its name, by its
// family (`machines.*`) or all of them (`*`), and the worst age, in seconds, a person who looks at it may see. A read
// that says nothing is read again each time it is asked, and nothing of it is kept.
export type Fresh = { readonly after: readonly string[]; readonly most: number };

// invariant: a declaration says what it does to a machine by its mark, and the mark is part of its type: `reads`
// changes nothing; `confirm` destroys what `confirm` says and runs only once the word is given; `plans` answers its
// plan instead in a context that plans, and is bound with that plan; `acts` changes the machine it is asked on though
// it asks no word and answers no plan. A declaration with no mark does not compile.
export type Reads<I extends Inputs, Out> = NoWord &
    Stated<I, Out> & {
        readonly fresh?: Fresh;
        readonly lasts?: never;
        readonly mark: 'reads';
    };
export type Confirms<I extends Inputs, Out> = Lasting &
    Stated<I, Out> &
    Worded & {
        readonly confirm: Destroys<I>;
        readonly confirmationHelp?: string;
        readonly mark: 'confirm';
        readonly yesFor?: readonly string[];
    };
// value: a call that `judges` holds the word to its plan itself, on the very plan it then runs (`judged`); one that
// `halts` stops when the person who asked goes, and answers what stayed: always, or for the inputs it says.
type Halting<I extends Inputs> = {
    readonly halts?: ((input: InputOf<I>) => boolean) | true;
};
export type Plans<I extends Inputs, Out> = Halting<I> &
    Lasting &
    Stated<I, Out> &
    Worded & {
        readonly confirm?: Destroys<I>;
        readonly judges?: true;
        readonly mark: 'plans';
    };
// value: an act may keep the options it no longer reads as `former`, each refused by its own sentence.
export type Acts<I extends Inputs, Out> = Halting<I> &
    Lasting &
    NoWord &
    Stated<I, Out> & {
        readonly former?: Readonly<Record<string, string>>;
        readonly mark: 'acts';
    };

export type Declaration<I extends Inputs, Out> =
    | Acts<I, Out>
    | Confirms<I, Out>
    | Plans<I, Out>
    | Reads<I, Out>;

export type Unplanned<I extends Inputs, Out> = Acts<I, Out> | Confirms<I, Out> | Reads<I, Out>;
