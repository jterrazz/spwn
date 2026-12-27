import type { Machine } from './machine.ts';
import type { Context, Handler } from './vocabulary.ts';

// value: one declared act of the extension, for one machine, with the command it carries, named by its call. The core
// derives its wire and its skill.
export type Call = {
    (machine: Machine): Handler;
    readonly command?: Command;
    // value: the same act answered for every machine at once, for a read that joins what each answered.
    readonly fanned?: (each: Each) => Handler;
};

// value: what one machine answered a read made of them all, or why it could not be read, in words.
export type Fanned<Out> =
    | { readonly machine: string; readonly answer: Out }
    | { readonly machine: string; readonly failure: string };

// value: a read made of every machine of this Mac, side by side: each answers or is said, and none hides another.
export type Each = <Out>(
    context: Context,
    read: (context: Context, machine: Machine) => Promise<Out>,
) => Promise<readonly Fanned<Out>[]>;

// value: what a text is held to, of a closed list: an input that takes text says which, so a name is refused where
// it is typed and never where it is used.
export type Grammar = 'address' | 'command' | 'free' | 'name' | 'words';

// value: 1 to 63 lowercase letters, digits and dashes, a dash never first: the name a thing is given.
export const nameGrammar: Grammar = 'name';
// value: a host, or a host and a port.
export const addressGrammar: Grammar = 'address';
// value: the words of a command, run as they are given.
export const commandGrammar: Grammar = 'command';
// value: what a person writes for another to read.
export const wordsGrammar: Grammar = 'words';
// value: no grammar is written for it yet: it is read as it is given. The list of these only shrinks.
export const freeGrammar: Grammar = 'free';

// value: where an input is written on the command line, one of three.
export type Place = 'argument' | 'option' | 'switch';

// value: a word after the verb, in its place.
export const asArgument: Place = 'argument';
// value: `--name`, then what it holds.
export const asOption: Place = 'option';
// value: `--name` alone: it is there or it is not.
export const asSwitch: Place = 'switch';

// value: the kind of value an input takes, when it is no name and no word of a few.
export type Value =
    | 'duration'
    | 'json'
    | 'number'
    | 'path'
    | 'secret'
    | 'size'
    | 'text'
    | 'time'
    | 'url';

export const takesText: Value = 'text';
export const takesNumber: Value = 'number';
export const takesSize: Value = 'size';
export const takesDuration: Value = 'duration';
export const takesTime: Value = 'time';
export const takesPath: Value = 'path';
export const takesURL: Value = 'url';
export const takesJSON: Value = 'json';
// value: a value asked for and never shown, given as an option alone.
export const takesSecret: Value = 'secret';

// value: what a call acts on, one of two while beta 1.0 is the Machine space alone.
export type Target = 'device' | 'machine';

// value: one machine, the one the handler is called for.
export const onMachine: Target = 'machine';
// value: this Mac itself, and never one it is paired with.
export const onDevice: Target = 'device';

// value: what a call that asks says before it runs: its question, what the call does in one sentence, and what is lost
// once it ran. Every face reads it from here: a document of a page says only that its button asks.
export type Question = {
    // invariant: it ends with a question mark.
    readonly title: string;
    readonly detail: string;
    readonly loses: string;
};

// value: one thing a call takes: its name, where it is written on the command line, and what it holds. It holds a
// name the list of a noun answers (`of`), a value of a kind (`takes`) or one word among a few (`among`); a switch
// holds nothing.
export type Input = {
    readonly name: string;
    readonly as: Place;
    readonly of?: string;
    readonly takes?: Value;
    readonly among?: readonly string[];
    // value: the call is refused without it.
    readonly required?: boolean;
    // value: it is given as many times as there are things to name.
    readonly many?: boolean;
    // value: a written call is declared with it and does not read it yet.
    readonly owed?: boolean;
    // value: it names what the call acts on, when that is no machine.
    readonly subject?: boolean;
    // value: what it holds when nothing is given, as it would be typed.
    readonly default?: string;
    // value: the options of the same call it is never given with.
    readonly without?: readonly string[];
    // value: the document a JSON value is, by the name the extension describes it under.
    readonly shape?: string;
    // value: what a text is held to, by the name of its grammar: a text says one, and no other value does.
    readonly grammar?: Grammar;
};

// value: how the command line offers one call of the extension: what the call acts on, and the marks its options and
// its refusals are derived from. The words of the command are the name of the call; nothing else of it is written. A
// written call carries its command, given to `defineCall`; `Extension.commands` lists the commands of the calls it owes.
export type Command = {
    // invariant: the name of a call the extension gives, or of one it owes, always `<extension>.<verb>`: an extension
    // commands its own noun alone, and the core refuses any other when it is composed.
    readonly call: string;
    // value: what the call acts on.
    readonly on: Target;
    // value: the call a bare noun is.
    readonly bare?: boolean;
    // value: a paired Mac may ask it; every other call is answered to this Mac alone.
    readonly far?: boolean;
    // value: it changes something, so its plan can be asked first.
    readonly plans?: boolean;
    // value: it asks yes or no before it runs.
    readonly confirms?: boolean;
    // value: it asks a name typed before it runs: the one its declaration names, or the machine's, typed as `--on`
    // gives it, for a call whose declaration names none.
    readonly names?: boolean;
    // value: it answers for every machine of this Mac when none is named: said of a call that `joins`, never by hand.
    readonly fans?: boolean;
    // value: it answers again at each change, and changes nothing.
    readonly watches?: boolean;
    // value: it needs a person at a terminal.
    readonly terminal?: boolean;
    // value: it is declared and not written: the command is known by name, and no call answers it yet.
    readonly owed?: boolean;
    // value: what the call takes, in the order a person types it: the one source the options of the command and the
    // fields of the desktop app are derived from. A machine is never one of them: what the call acts on is `on`.
    readonly inputs?: readonly Input[];
    // value: the failures the call refuses with, each by its code: the ones a typed action shows as its own.
    // invariant: written for every call, and empty for one that refuses with nothing of its own.
    readonly refuses: readonly string[];
    // value: what the call says before it runs.
    // invariant: said exactly when the call is marked `confirms` or `names`.
    readonly question?: Question;
};
