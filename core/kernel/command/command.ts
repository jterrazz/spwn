import { worded as asksItsWord, brick, planning, verb } from '../call/call.ts';
import type { Handler, Meta } from '../call/call.ts';
import { marshal } from '../call/json.ts';
import type { Context } from '../confirmation/context.ts';
import { exit, exitOK } from '../failure/failure.ts';
import type { Exit } from '../failure/failure.ts';
import { from } from '../failure/mode.ts';
import { nearest } from '../schema/wording.ts';
import { handOver } from './answered.ts';
import type { Answer } from './answered.ts';
import { badUsage, unknown } from './modes.ts';
import { placedWords } from './placed.ts';
import type { Place } from './placed.ts';
import { help, index, on, typedOf, usage, wrongOption } from './usage.ts';
import { worded } from './word.ts';
import { input, machinery, parse } from './words.ts';
import type { Machinery } from './words.ts';

export type { Answer } from './answered.ts';

// value: the noun of the calls a word that stands alone is: `status` is `engine.status`.
const own = 'engine';

// value: the word that asks the help of what follows it, or the list of every command alone, when no call of the
// engine takes it.
export const helpWord = 'help';

function words(answer: string): Answer {
    return { call: '', document: undefined, words: answer };
}

// value: the commands of one program, derived from the calls it lists:
// `<program> <brick> <verb> <arguments> [--flag value] [--json] [--help]`. A face asks `answer` and is handed what
// to draw; the program writes nothing. `excepted` holds the commands whose call has another name, by their words:
// `reset` is `memory.reset`.
export class Program {
    readonly calls: readonly Handler[];
    readonly excepted: Readonly<Record<string, string>>;
    readonly hidden: ReadonlySet<string>;
    // value: the words of `excepted` a call is typed by alone even where the word is its own noun, `overview`; a noun
    // that only defaults to one of its verbs is not one, so its help still lists its verbs.
    readonly alone: ReadonlySet<string>;
    readonly name: string;

    constructor(program: {
        readonly calls: readonly Handler[];
        readonly excepted?: Readonly<Record<string, string>>;
        readonly hidden?: ReadonlySet<string>;
        readonly alone?: ReadonlySet<string>;
        readonly name: string;
    }) {
        this.calls = program.calls;
        this.excepted = program.excepted ?? {};
        this.hidden = program.hidden ?? new Set();
        this.alone = program.alone ?? new Set();
        this.name = program.name;
    }

    // invariant: a program answers what its words ask and writes nothing: each document a call answers is handed to
    // `each`, a watch once per change, and a failure is thrown. What draws an answer, for a person, a pipe or as
    // data, is the face that asked.
    async answer(
        context: Context,
        args: readonly string[],
        each: (answer: Answer) => void,
    ): Promise<void> {
        const [said, flags, refusal, bare] = parse(args, this.switches());
        if (refusal !== undefined) {
            throw badUsage.of(this.lacking(said, bare) ?? refusal);
        }
        const asked = machinery(flags);
        const helped =
            said[0] === helpWord &&
            !this.calls.some((one) => one.meta().name === `${own}.${helpWord}`);
        const typed = helped ? said.slice(1) : said;
        const told = this.helping(typed, asked.help || helped);
        if (told !== undefined) {
            each(words(told));
            return;
        }
        const [handler, reached] = this.lookup(typed);
        if (handler === undefined) {
            throw this.unknown(typed);
        }
        const meta = handler.meta();
        const [raw, document] = input(
            { program: this.name, typed: this.typed(meta) },
            meta,
            typed.slice(reached),
            flags,
        );
        const asking = this.asking(context, meta, raw, {
            ...asked,
            erasing: document.get(meta.erases),
        });
        const out = await handler.invoke(asking, raw, (one) => {
            each({ call: meta.name, document: one, words: '' });
        });
        if (asked.plan) {
            each({ call: meta.name, document: out, words: '' });
        } else if (!meta.watch && !meta.follows) {
            handOver(meta, out, each);
        }
    }

    // value: what is wrong with the option that ends the words with no value, by the command they name; nothing when
    // they name none.
    private lacking(said: readonly string[], bare: string | undefined): string | undefined {
        const [handler] = said.length === 0 ? [undefined] : this.lookup(said);
        if (bare === undefined || handler === undefined) {
            return undefined;
        }
        const meta = handler.meta();
        return wrongOption(bare, usage(this.name, meta, this.typed(meta)));
    }

    // value: the context a command's call is asked in, once its word is judged; a word the call does not ask, or a
    // plan of a call that plans none, is a usage the command does not read.
    private asking(
        context: Context,
        meta: Meta,
        raw: string,
        asked: Machinery & { readonly erasing: unknown },
    ): Context {
        const erases = meta.erases !== '' && asked.erasing === 'true';
        const naming = meta.names !== '' || asksItsWord(meta, raw) || erases;
        const unread = [
            asked.plan && !meta.plans ? '--plan' : undefined,
            asked.yes && naming ? '--yes' : undefined,
            asked.named && !naming ? '--confirm' : undefined,
        ].find((one) => one !== undefined);
        if (unread !== undefined) {
            throw badUsage.of(
                `${unread} is not an option here. Usage: ${usage(this.name, meta, this.typed(meta))}`,
            );
        }
        const confirmed = worded(context, meta, raw, asked);
        return asked.plan ? planning(confirmed) : confirmed;
    }

    // invariant: a proof with no face reads of a command what a face is handed, and no drawing: each answer, the words
    // of the machinery as they are or the document of a call as JSON, one a line; then the failure as its error says
    // it, by its code, its subject and its cause, with the status of its type.
    async told(
        context: Context,
        args: readonly string[],
    ): Promise<readonly [exit: Exit, answered: string, refused: string]> {
        let answered = '';
        try {
            await this.answer(context, args, (one) => {
                answered += one.call === '' ? one.words : `${marshal(one.document, false)}\n`;
            });
            return [exitOK, answered, ''];
        } catch (error) {
            const failed = from(error);
            return [exit(failed.mode.type), answered, failed.error()];
        }
    }

    // value: the name of the call the words of a command reach, by the lookup an answer takes, and whether one does;
    // it reads no input and answers nothing.
    named(args: readonly string[]): readonly [name: string, found: boolean] {
        const [said] = parse(args, this.switches());
        const [handler] = said.length === 0 ? [undefined] : this.lookup(said);
        return handler === undefined ? ['', false] : [handler.meta().name, true];
    }

    // value: whether the words name a call that acts on a machine, so reads `--on`, and whether they already give it.
    on(args: readonly string[]): readonly [acts: boolean, given: boolean] {
        const [said, flags] = parse(args, this.switches());
        const [handler] = said.length === 0 ? [undefined] : this.lookup(said);
        if (handler === undefined) {
            return [false, false];
        }
        return [handler.meta().inputs.some((one) => one.on), flags.has(on)];
    }

    // value: the words with each value of an input their call declares `path` handed to `place` (`placedWords`).
    placed(args: readonly string[], place: Place): readonly string[] {
        const switches = this.switches();
        const [said] = parse(args, switches);
        const [handler, named] = said.length === 0 ? [undefined, 0] : this.lookup(said);
        const meta = handler?.meta();
        return meta === undefined ? args : placedWords(args, meta, { named, place, switches });
    }

    // value: the flags that hold no value: the three of the machinery, and every switch a call of the program takes,
    // by its name and by its letter, kept as `-<letter>`.
    // invariant: a name or a letter is a switch for every command once one call takes it as one, so the words are
    // parsed alike before the command they name is known.
    private switches(): ReadonlySet<string> {
        const switches = new Set(['help', 'plan', 'yes']);
        for (const one of this.calls.flatMap((handler) => handler.meta().inputs)) {
            if (one.switch) {
                switches.add(one.name);
                if (one.short !== '') {
                    switches.add(`-${one.short}`);
                }
            }
        }
        return switches;
    }

    // value: the words of the machinery that answer instead of a call: the list of every command for no words, the
    // list of a noun's commands or the help of one command when the help is asked; none when a call is asked.
    private helping(typed: readonly string[], asked: boolean): string | undefined {
        const named = (meta: Meta): string => this.typed(meta);
        if (typed.length === 0) {
            return index(this.name, this.shown(), named);
        }
        if (!asked) {
            return undefined;
        }
        const nouned = this.nouned(typed);
        if (nouned.length > 0) {
            return index(this.name, nouned, named, `${typed[0] ?? ''} <verb>`);
        }
        const [handler] = this.lookup(typed);
        if (handler === undefined) {
            throw this.unknown(typed);
        }
        return help(this.name, handler.meta(), this.typed(handler.meta()));
    }

    // value: the words a person types a call by: a call of the engine by its verb alone, a call one word of the
    // exceptions names, that is not its own noun or is typed alone (`overview`), by that word; any other by its noun
    // and its verb.
    typed(meta: Meta): string {
        if (brick(meta) === own) {
            return verb(meta);
        }
        const noun = brick(meta);
        const word = Object.keys(this.excepted).find(
            (said) =>
                this.excepted[said] === meta.name &&
                !said.includes(' ') &&
                (said !== noun || this.alone.has(said)),
        );
        return word ?? typedOf(meta);
    }

    // value: the calls the list of every command shows, the hidden ones left out.
    private shown(): readonly Handler[] {
        return this.calls.filter((handler) => !this.hidden.has(handler.meta().name));
    }

    // value: the calls shown under the noun the words are, when they are one word that is no command of its own; none
    // otherwise.
    private nouned(said: readonly string[]): readonly Handler[] {
        const [word = ''] = said;
        const metas = this.calls.map((handler) => handler.meta());
        if (said.length !== 1 || metas.some((meta) => this.typed(meta) === word)) {
            return [];
        }
        return this.shown().filter((handler) => brick(handler.meta()) === word);
    }

    private unknown(typed: readonly string[]): Error {
        const name = typed.join(' ');
        const near = nearest(
            name,
            this.shown().map((handler) => this.typed(handler.meta())),
        );
        return unknown.of(name, near === '' ? undefined : `\`${near}\``);
    }

    private find(name: string): Handler | undefined {
        return this.calls.find((handler) => handler.meta().name === name);
    }

    private excepting(
        said: readonly string[],
        named: number,
    ): readonly [Handler | undefined, number] | undefined {
        const typed = said.slice(0, named).join(' ');
        if (!Object.hasOwn(this.excepted, typed)) {
            return undefined;
        }
        const handler = this.find(this.excepted[typed] ?? '');
        return [handler, handler === undefined ? 0 : named];
    }

    // invariant: the longest command wins. Two words the exceptions name are the call they give them, and no other;
    // else two words name the call `<noun>.<verb>`; else one word the exceptions name is the call they give it, and no
    // other; else a word that stands alone, or one whose next word names no call with it, is a call of the engine. It
    // answers how many words named the call.
    private lookup(said: readonly string[]): readonly [Handler | undefined, number] {
        if (said.length >= 2) {
            const two = this.excepting(said, 2);
            if (two !== undefined) {
                return two;
            }
            const named = this.find(`${said[0] ?? ''}.${said[1] ?? ''}`);
            if (named !== undefined) {
                return [named, 2];
            }
        }
        const one = this.excepting(said, 1);
        if (one !== undefined) {
            return one;
        }
        const engine = this.find(`${own}.${said[0] ?? ''}`);
        return [engine, engine === undefined ? 0 : 1];
    }
}
