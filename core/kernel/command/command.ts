import { worded as asksItsWord, planning } from '../call/call.ts';
import type { Handler, Meta } from '../call/call.ts';
import { marshal } from '../call/json.ts';
import type { Context } from '../confirmation/context.ts';
import { exit, exitOK } from '../failure/failure.ts';
import type { Exit } from '../failure/failure.ts';
import { from } from '../failure/mode.ts';
import { badUsage, unknown } from './modes.ts';
import { help, index, on, usage } from './usage.ts';
import { worded } from './word.ts';
import { flagOf, input, last, parse } from './words.ts';
import type { Flags } from './words.ts';

// value: one answer of a command: the document a call answered, under the name of that call; or the words of the
// machinery itself, the help of a command or the list of every command, which no call answers.
export type Answer = { readonly call: string; readonly document: unknown; readonly words: string };

// value: the flags of the machinery, taken out of what a command reads: its help, its yes, its plan, and the text typed
// after `--confirm` when it was typed.
type Machinery = {
    readonly help: boolean;
    readonly named: boolean;
    readonly plan: boolean;
    readonly typed: string;
    readonly yes: boolean;
};

function machinery(flags: Flags): Machinery {
    const confirmed = flags.get('confirm');
    const said = {
        help: flags.has('help'),
        named: confirmed !== undefined,
        plan: flags.has('plan'),
        typed: last(confirmed ?? []),
        yes: flags.has('yes'),
    };
    for (const name of ['help', 'yes', 'plan', 'confirm']) {
        flags.delete(name);
    }
    return said;
}

// value: the noun of the calls a word that stands alone is: `status` is `engine.status`.
const own = 'engine';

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
    readonly name: string;

    constructor(program: {
        readonly calls: readonly Handler[];
        readonly excepted?: Readonly<Record<string, string>>;
        readonly name: string;
    }) {
        this.calls = program.calls;
        this.excepted = program.excepted ?? {};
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
        const [said, flags, complete] = parse(args, this.switches());
        if (!complete) {
            throw badUsage.of(args.join(' '));
        }
        const asked = machinery(flags);
        if (said.length === 0) {
            each(words(index(this.name, this.calls)));
            return;
        }
        const [handler, reached] = this.lookup(said);
        if (handler === undefined) {
            throw unknown.of(said.join(' '));
        }
        const meta = handler.meta();
        if (asked.help) {
            each(words(help(this.name, meta)));
            return;
        }
        const [raw, document] = input(this.name, meta, said.slice(reached), flags);
        const asking = this.asking(context, meta, raw, {
            ...asked,
            erasing: document.get(meta.erases),
        });
        const out = await handler.invoke(asking, raw, (one) => {
            each({ call: meta.name, document: one, words: '' });
        });
        if (asked.plan || (!meta.watch && !meta.follows)) {
            each({ call: meta.name, document: out, words: '' });
        }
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
        if ((asked.plan && !meta.plans) || (asked.yes && naming) || (asked.named && !naming)) {
            throw badUsage.of(usage(this.name, meta));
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

    // invariant: each value the words give an input its call declares `path` is handed to `place`, at the place it was
    // typed, `--<name>=<value>` included; every other word is sent as it was typed (E2E-FIX-A #1). The words are read
    // by the grammar an answer reads them by: the words that name the command first, then each argument in its order,
    // the last that takes the rest taking every word left, and a flag by its name or its letter.
    placed(args: readonly string[], place: (word: string) => string): readonly string[] {
        const switches = this.switches();
        const [said] = parse(args, switches);
        const [handler, named] = said.length === 0 ? [undefined, 0] : this.lookup(said);
        const meta = handler?.meta();
        const paths = new Set(
            Object.entries(meta?.declared ?? {})
                .filter(([, one]) => one.path === true)
                .map(([name]) => name),
        );
        if (meta === undefined || paths.size === 0) {
            return args;
        }
        const argued = meta.inputs.filter((one) => one.argument && !one.on);
        const flags = new Map(
            meta.inputs
                .filter((one) => !one.argument && !one.switch)
                .flatMap((one) => [
                    [one.name, one.name] as const,
                    ...(one.short === '' ? [] : [[`-${one.short}`, one.name] as const]),
                ]),
        );
        const sent = [...args];
        let words = 0;
        let ended = false;
        for (let at = 0; at < sent.length; at += 1) {
            const word = sent[at] ?? '';
            const flag = ended ? undefined : flagOf(word);
            if (!ended && word === '--') {
                ended = true;
            } else if (flag === undefined) {
                const index = words - named;
                words += 1;
                const one = index < 0 ? undefined : (argued[index] ?? argued.at(-1));
                const takes = one !== undefined && (argued[index] !== undefined || one.rest);
                if (takes && paths.has(one.name)) {
                    sent[at] = place(word);
                }
            } else if (!switches.has(flag.split('=')[0] ?? '')) {
                const equal = flag.indexOf('=');
                const name = flags.get(equal === -1 ? flag : flag.slice(0, equal));
                const pathed = name !== undefined && paths.has(name);
                if (equal !== -1 && pathed) {
                    sent[at] = `${word.slice(0, word.length - flag.length + equal + 1)}${place(flag.slice(equal + 1))}`;
                } else if (equal === -1 && at + 1 < sent.length) {
                    at += 1;
                    if (pathed) {
                        sent[at] = place(sent[at] ?? '');
                    }
                }
            }
        }
        return sent;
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
