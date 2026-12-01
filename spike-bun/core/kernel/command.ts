import {
    BadInput,
    brickOf,
    field,
    keys,
    Unknown as NoCall,
    verbOf,
    worded,
    written,
} from './call.js';
import type { Handler, Input, Meta } from './call.js';
import { given, Mismatch, named, plain, typed } from './confirmation.js';
import type { Asked } from './confirmation.js';
import { because, exitOf, Failure, from, of } from './failure.js';
import type { Mode } from './failure.js';

export const TwoTargets: Mode = {
    code: 'command.two-targets',
    repair: 'name what the call is made on once, as its target',
    type: 'refused',
    when: 'the call names what it is made on twice, as its target and in its input, so nothing ran',
};

export const NoTarget: Mode = {
    code: 'command.no-target',
    repair: 'ask the call with its input alone',
    type: 'refused',
    when: 'the call takes no input that names what it is made on, so it is given no target and nothing ran',
};

export const Broke: Mode = {
    code: 'command.call-broke',
    repair: 'run it again; the log of Spwn records each time it broke',
    type: 'failed',
    when: 'Spwn broke while it answered the call, and stays open',
};

export const Lost: Mode = {
    code: 'command.engine-lost',
    repair: 'open Spwn again, then run it again: what finished before it stopped stays done',
    type: 'failed',
    when: 'the engine stopped answering in the middle of the call',
};

export const UnknownCommand: Mode = {
    code: 'command.unknown',
    repair: 'run the program with no argument to list every command',
    type: 'not-found',
    when: 'no call of this program has that name',
};

export const BadUsage: Mode = {
    code: 'command.bad-usage',
    repair: 'run the command with --help to read its inputs',
    type: 'refused',
    when: 'the words given are not the inputs the command reads',
};

// value: a failure as it crosses from one process to another, whole, so that it is told on the other side word for
// word as it would be here.
export type Carried = {
    readonly code: string;
    readonly holds?: Carried;
    readonly repair: string;
    readonly said?: string;
    readonly subject?: string;
    readonly type: Mode['type'];
    readonly when: string;
};

export function carry(failed: Failure): Carried {
    const said = failed.said();
    return {
        code: failed.mode.code,
        type: failed.mode.type,
        when: failed.mode.when,
        repair: failed.mode.repair,
        ...(failed.subject === '' ? {} : { subject: failed.subject }),
        ...(said === '' ? {} : { said }),
        ...(failed.held instanceof Failure ? { holds: carry(failed.held) } : {}),
    };
}

// value: a call asked of a program that runs in another process, as one line.
export type Line = {
    readonly call: string;
    readonly confirmed?: boolean;
    readonly input?: unknown;
    readonly planned?: boolean;
    readonly target?: string;
    readonly typed?: string;
};

function subject(meta: Meta): string {
    if (meta.names !== '') {
        return meta.names;
    }
    const on = meta.inputs.find((one) => one.on === true);
    const first = meta.inputs.find(
        (one) => one.argument === true && one.optional !== true && one.rest !== true,
    );
    return on?.name ?? first?.name ?? '';
}

// invariant: a target is the one place what a call is made on is named: it is placed in the input the declaration
// says the call is made on, and a call that takes none, or whose input already names one, is refused before it runs,
// so the thing a face showed is the thing acted on.
export function targeted(meta: Meta, input: string, target: string): string {
    if (target === '') {
        return input;
    }
    const placed = subject(meta);
    if (placed === '') {
        throw of(NoTarget, meta.name);
    }
    const pairs = input === '' ? [] : keys(input);
    if (pairs === undefined) {
        throw because(BadInput, meta.name, new Error('json: the input is no document'));
    }
    if (pairs.some((pair) => pair.key.toLowerCase() === placed.toLowerCase())) {
        throw of(TwoTargets, meta.name);
    }
    const fields = new Map(pairs.map((pair) => [pair.key, pair.raw]));
    fields.set(placed, JSON.stringify(target));
    const sorted = [...fields.entries()].toSorted(([one], [other]) => (one < other ? -1 : 1));
    return `{${sorted.map(([key, raw]) => `${JSON.stringify(key)}:${raw}`).join(',')}}`;
}

export type Said = { readonly named: boolean; readonly typed: string; readonly yes: boolean };

export function confirmedBy(meta: Meta, erases: boolean): string {
    if (!erases) {
        return meta.names;
    }
    return meta.inputs.find((one) => one.on === true)?.name ?? 'on';
}

// invariant: the one place a name typed is matched, for the command line in this process and for every line the
// engine serves: no face's say-so that it matched one is taken. A call whose word is a name takes no yes: the name
// typed is held against the word the call declares, or else the name it destroys, read from its input as the call
// reads it, and the same name gives the word, another is refused before anything runs. Any other call takes the yes,
// and a name typed with it is carried as typed.
export function wordedBy(asked: Asked, meta: Meta, input: string, said: Said): Asked {
    const erases = meta.erases !== '' && field(input, meta.erases) === 'true';
    const asksWord = worded(meta, input);
    if (meta.names === '' && !asksWord && !erases) {
        const yes = said.yes ? given(asked) : asked;
        return said.named ? typed(yes, said.typed) : yes;
    }
    const on = asksWord ? meta.word : field(input, confirmedBy(meta, erases));
    if (!said.named) {
        return asked;
    }
    if (erases && on === '') {
        return typed(asked, said.typed);
    }
    if (said.typed !== on) {
        throw of(Mismatch, said.typed);
    }
    return named(asked, said.typed);
}

function asLine(raw: string): Line | undefined {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (
            typeof parsed !== 'object' ||
            parsed === null ||
            !('call' in parsed) ||
            typeof parsed.call !== 'string'
        ) {
            return undefined;
        }
        const read = parsed as Record<string, unknown>;
        return {
            call: parsed.call,
            confirmed: read.confirmed === true,
            planned: read.planned === true,
            target: typeof read.target === 'string' ? read.target : '',
            typed: typeof read.typed === 'string' ? read.typed : '',
        };
    } catch {
        return undefined;
    }
}

// invariant: one connection answers one call. The call is found among the handlers by its name, asked with the word
// when it was given, and answered as one line, the answer or the failure. A call that throws what is no failure is
// answered as `Broke`, naming the call and never what was thrown, which may be a secret, and the process serves on.
export async function serve(
    raw: string,
    handlers: readonly Handler[],
    gone?: AbortSignal,
): Promise<string | undefined> {
    const line = asLine(raw);
    if (line === undefined) {
        return undefined;
    }
    const handler = handlers.find((one) => one.meta.name === line.call);
    if (handler === undefined) {
        return written({ failure: carry(of(NoCall, line.call)) });
    }
    try {
        const sent = held(raw, 'input');
        const input = targeted(handler.meta, sent, line.target ?? '');
        const said: Said = {
            named: line.typed !== '',
            typed: line.typed ?? '',
            yes: line.confirmed === true,
        };
        const asked = wordedBy(
            { ...plain, gone, planning: line.planned === true },
            handler.meta,
            input,
            said,
        );
        let out: unknown;
        try {
            out = await handler.invoke(asked, input);
        } catch (error) {
            if (error instanceof Failure) {
                throw error;
            }
            throw of(Broke, handler.meta.name);
        }
        return written({ answer: out });
    } catch (error) {
        return written({ failure: carry(from(error)) });
    }
}

function held(raw: string, name: string): string {
    const pairs = keys(raw) ?? [];
    return pairs.findLast((pair) => pair.key === name && pair.raw !== 'null')?.raw ?? '';
}

// value: the commands of one program, derived from the calls it lists:
// `<program> <brick> <verb> <arguments> [--flag value] [--json]`.
export type Program = {
    readonly calls: readonly Handler[];
    readonly excepted: Readonly<Record<string, string>>;
    readonly name: string;
};

type Parsed = { complete: boolean; flags: Map<string, string[]>; words: string[] };

function switches(program: Program): Set<string> {
    const read = new Set(['help', 'yes', 'plan']);
    for (const handler of program.calls) {
        for (const input of handler.meta.inputs) {
            if (input.switch === true) {
                read.add(input.name);
            }
        }
    }
    return read;
}

// invariant: a word that opens with `--` is a flag; a switch takes no value, every other flag takes the next word or
// what follows `=`, and is incomplete without one. A flag given again adds its value after the ones before. A lone
// `--` ends the flags.
function parse(args: readonly string[], valueless: ReadonlySet<string>): Parsed {
    const read: Parsed = { complete: true, flags: new Map(), words: [] };
    for (let at = 0; at < args.length; at += 1) {
        const word = args[at] ?? '';
        if (word === '--') {
            read.words.push(...args.slice(at + 1));
            return read;
        }
        if (!word.startsWith('--')) {
            read.words.push(word);
            continue;
        }
        const cut = word.indexOf('=');
        const name = cut === -1 ? word.slice(2) : word.slice(2, cut);
        let value = cut === -1 ? '' : word.slice(cut + 1);
        if (cut === -1 && !valueless.has(name)) {
            if (at + 1 === args.length) {
                read.complete = false;
                continue;
            }
            at += 1;
            value = args[at] ?? '';
        }
        read.flags.set(name, [...(read.flags.get(name) ?? []), value]);
    }
    return read;
}

// invariant: the longest command wins. Two words name the call `<noun>.<verb>`; else one word the exceptions name is
// the call they give it; else a word that stands alone is a call of the engine.
function lookup(
    program: Program,
    words: readonly string[],
): undefined | { handler: Handler; reached: number } {
    const find = (name: string): Handler | undefined =>
        program.calls.find((one) => one.meta.name === name);
    const [first = '', second] = words;
    const pair = second === undefined ? undefined : find(`${first}.${second}`);
    if (pair !== undefined) {
        return { handler: pair, reached: 2 };
    }
    const one = find(program.excepted[first] ?? `engine.${first}`);
    return one === undefined ? undefined : { handler: one, reached: 1 };
}

function writtenAs(input: Input): string {
    if (input.on === true) {
        return '--on';
    }
    if (input.rest === true) {
        return `<${input.name}...>`;
    }
    return input.argument === true ? `<${input.name}>` : `--${input.name}`;
}

export function usage(program: string, meta: Meta): string {
    let said = `${program} ${brickOf(meta)} ${verbOf(meta)}`;
    for (const input of meta.inputs) {
        if (input.on === true) {
            continue;
        }
        if (input.optional === true) {
            said += ` [${writtenAs(input)}]`;
        } else if (input.argument === true) {
            said += ` ${writtenAs(input)}`;
        }
    }
    for (const input of meta.inputs) {
        if (input.on === true) {
            said += ` [--on <${input.name}>]`;
        } else if (input.switch === true) {
            said += ` [--${input.name}]`;
        } else if (input.argument !== true) {
            said += ` [--${input.name} <${input.name}>]`;
        }
    }
    if (meta.plans) {
        said += ' [--plan]';
    }
    if (meta.names !== '') {
        said += ` [--confirm <${meta.names}>]`;
    } else if (meta.word !== '') {
        said += ` [--confirm ${meta.word}]`;
    } else if (meta.confirms) {
        said += ' [--yes]';
    }
    return `${said} [--json]`;
}

// invariant: the words left after the command are its arguments in their order. `--on` is read by a call that acts
// on a machine alone: any other command refuses it, as it refuses every flag it does not read.
function inputOf(
    program: string,
    meta: Meta,
    words: readonly string[],
    flags: Map<string, string[]>,
): Record<string, string> {
    const read: Record<string, string> = {};
    const left = [...words];
    for (const input of meta.inputs) {
        const name = input.on === true ? 'on' : input.name;
        if (input.argument === true) {
            const next = input.rest === true ? left.splice(0).join(' ') : left.shift();
            if (next !== undefined && next !== '') {
                read[input.name] = next;
            } else if (input.optional !== true) {
                throw of(BadUsage, usage(program, meta));
            }
            continue;
        }
        const values = flags.get(name);
        if (values === undefined) {
            continue;
        }
        flags.delete(name);
        read[input.name] = input.switch === true ? 'true' : (values.at(-1) ?? '');
    }
    if (left.length > 0 || flags.size > 0) {
        throw of(BadUsage, usage(program, meta));
    }
    return read;
}

export type Told = {
    readonly answered: string;
    readonly exit: 0 | 1 | 2;
    readonly refused: string;
};

// invariant: a proof with no face reads of a command what a face is handed, and no drawing: the document of a call as
// JSON, one a line; then the failure as its error says it, by its code, its subject and its cause, with the status of
// its type.
export async function told(
    program: Program,
    args: readonly string[],
    asked: Asked = plain,
): Promise<Told> {
    try {
        const { complete, flags, words } = parse(args, switches(program));
        if (!complete) {
            throw of(BadUsage, args.join(' '));
        }
        const yes = flags.delete('yes');
        const plan = flags.delete('plan');
        const confirmed = flags.get('confirm');
        flags.delete('confirm');
        const found = lookup(program, words);
        if (found === undefined) {
            throw of(UnknownCommand, words.join(' '));
        }
        const { meta } = found.handler;
        const input = JSON.stringify(
            inputOf(program.name, meta, words.slice(found.reached), flags),
        );
        const erases = meta.erases !== '' && field(input, meta.erases) === 'true';
        const naming = meta.names !== '' || worded(meta, input) || erases;
        if ((plan && !meta.plans) || (yes && naming) || (confirmed !== undefined && !naming)) {
            throw of(BadUsage, usage(program.name, meta));
        }
        const said: Said = { named: confirmed !== undefined, typed: confirmed?.at(-1) ?? '', yes };
        const worded_ = wordedBy({ ...asked, planning: plan }, meta, input, said);
        const out = await found.handler.invoke(worded_, input);
        return { answered: `${JSON.stringify(out)}\n`, exit: 0, refused: '' };
    } catch (error) {
        const failed = from(error);
        return { answered: '', exit: exitOf(failed.mode.type), refused: failed.told() };
    }
}
