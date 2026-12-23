import { marshal } from '../../../../../kernel/call/json.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Command } from '../../../contract/local.ts';
import type { Admin, Reader, Writer } from '../../../contract/root.ts';

// value: one step of a plan as the engine writes it to the child: its words, the program and the words it runs, and the
// input it is handed, in base64.
type Step = {
    readonly does: string;
    readonly input?: string | undefined;
    readonly run: readonly string[];
};

// value: one line the engine writes to the child of a plan: first the plan's admin steps and the program that asks,
// then one admin step to run.
export type Request = {
    readonly askpass?: string;
    readonly input?: string | undefined;
    readonly run?: readonly string[];
    readonly steps?: readonly Step[];
};

// value: one line the child answers.
export type Answer = {
    readonly error?: string;
    readonly errors?: string;
    readonly exit?: number;
    readonly output?: string;
    readonly refused?: boolean;
    readonly unsupervised?: boolean;
};

// invariant: the input of a command is bytes and nothing else: no program, path nor option is read from it, whatever it
// says. It crosses to the child on this pipe alone, which no other process reads, and goes from there to the standard
// input of the step alone: never to its words, its environment, the question, an answer or a failure.
export function inputOf({ input }: Command): Pick<Step, 'input'> {
    return input === undefined || input.empty()
        ? {}
        : { input: Buffer.from(input.reveal() ?? []).toString('base64') };
}

// value: a command as the child runs it, from the words and the input it read.
export function commandOf({ input, run }: Pick<Step, 'input' | 'run'>): Command {
    const [program = '', ...args] = run;
    return {
        ...(run.length === 0 ? {} : { args }),
        ...(input === undefined ? {} : { input: hold('', Buffer.from(input, 'base64')) }),
        program,
    };
}

// value: the admin steps of a plan as the engine writes them to the child, and back as the child reads them.
export function toWire(steps: readonly Admin[]): readonly Step[] {
    return steps.map((admin) => ({
        does: admin.does,
        ...inputOf(admin.command),
        run: [admin.command.program, ...(admin.command.args ?? [])],
    }));
}

export function fromWire(read: readonly Step[]): readonly Admin[] {
    return read.map((one) => ({ command: commandOf(one), does: one.does }));
}

const encoder = new TextEncoder();

// value: a line written as Go's encoder writes the value, then its new line.
async function written(to: Writer, ordered: object): Promise<void> {
    await to.write(encoder.encode(`${marshal(ordered)}\n`));
}

// invariant: each line is written with its fields in Go's order and those empty left out, as Go's `omitempty` leaves
// them, so the two ends read each other's lines byte for byte.
export async function asked(to: Writer, line: Request): Promise<void> {
    await written(to, {
        ...(line.askpass === undefined || line.askpass === '' ? {} : { askpass: line.askpass }),
        ...(line.steps === undefined || line.steps.length === 0 ? {} : { steps: line.steps }),
        ...(line.run === undefined || line.run.length === 0 ? {} : { run: line.run }),
        ...(line.input === undefined ? {} : { input: line.input }),
    });
}

export async function answered(to: Writer, line: Answer): Promise<void> {
    await written(to, {
        ...(line.refused === true ? { refused: true } : {}),
        ...(line.error === undefined || line.error === '' ? {} : { error: line.error }),
        ...(line.output === undefined || line.output === '' ? {} : { output: line.output }),
        ...(line.errors === undefined || line.errors === '' ? {} : { errors: line.errors }),
        ...(line.exit === undefined || line.exit === 0 ? {} : { exit: line.exit }),
        ...(line.unsupervised === true ? { unsupervised: true } : {}),
    });
}

// invariant: a line that is no value is refused in words that quote none of it, since it may hold an input.
function parsed(line: string): unknown {
    try {
        return JSON.parse(line) as unknown;
    } catch {
        throw new SyntaxError('a line of the plan is no value');
    }
}

// value: the lines a reader is read by, one value at a time: what follows the last new line is a line at the end.
export class Lines {
    readonly #decoder = new TextDecoder();
    readonly #from: Reader;
    #kept = '';
    #ended = false;

    constructor(from: Reader) {
        this.#from = from;
    }

    // invariant: the next line holding anything but space, nothing once the reader ended; a value spread over more
    // than one line, or two on one line, is no value of this wire.
    async next(): Promise<unknown> {
        for (;;) {
            const at = this.#kept.indexOf('\n');
            if (at !== -1) {
                const line = this.#kept.slice(0, at);
                this.#kept = this.#kept.slice(at + 1);
                if (line.trim() !== '') {
                    return parsed(line);
                }
            } else if (this.#ended) {
                const last = this.#kept;
                this.#kept = '';
                return last.trim() === '' ? undefined : parsed(last);
            } else {
                const bytes = await this.#from.read();
                if (bytes === undefined) {
                    this.#ended = true;
                    this.#kept += this.#decoder.decode();
                } else {
                    this.#kept += this.#decoder.decode(bytes, { stream: true });
                }
            }
        }
    }
}

function record(value: unknown): Readonly<Record<string, unknown>> {
    if (value === null) {
        return {};
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('a line of the plan is no object');
    }
    return Object.fromEntries(Object.entries(value));
}

function words(value: unknown, field: string): readonly string[] | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    if (!Array.isArray(value)) {
        throw new TypeError(`${field} is no list of words`);
    }
    return value.map((one: unknown) => {
        if (typeof one !== 'string') {
            throw new TypeError(`${field} is no list of words`);
        }
        return one;
    });
}

function text(value: unknown, field: string): string | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    if (typeof value !== 'string') {
        throw new TypeError(`${field} is no text`);
    }
    return value;
}

// invariant: an input is read whole or refuses its line, in words that quote none of it: base64 as `inputOf` writes it.
// Its bound is the plan's (`sound`), which the child judges before it asks, and a step's input is its plan's.
function fed(value: unknown): string | undefined {
    const read = text(value, 'input');
    if (read === undefined) {
        return undefined;
    }
    if (Buffer.from(read, 'base64').toString('base64') !== read) {
        throw new TypeError('input is no bytes a step is handed');
    }
    return read;
}

// invariant: a line is read as Go's decoder reads it into its value: a field it does not know is passed over, a field
// absent or null is empty, and a field of another kind refuses the line.
export function request(value: unknown): Request {
    const read = record(value);
    const { steps } = read;
    if (steps !== undefined && steps !== null && !Array.isArray(steps)) {
        throw new TypeError('steps is no list');
    }
    const askpass = text(read.askpass, 'askpass');
    const run = words(read.run, 'run');
    const input = fed(read.input);
    return {
        ...(askpass === undefined ? {} : { askpass }),
        ...(input === undefined ? {} : { input }),
        ...(run === undefined ? {} : { run }),
        steps: (Array.isArray(steps) ? (steps as readonly unknown[]) : []).map((one) => {
            const step = record(one);
            return {
                does: text(step.does, 'does') ?? '',
                input: fed(step.input),
                run: words(step.run, 'run') ?? [],
            };
        }),
    };
}

export function answer(value: unknown): Answer {
    const read = record(value);
    const { exit, refused, unsupervised } = read;
    if (exit !== undefined && exit !== null && !Number.isInteger(exit)) {
        throw new TypeError('exit is no whole number');
    }
    for (const [field, told] of [
        ['refused', refused],
        ['unsupervised', unsupervised],
    ] as const) {
        if (told !== undefined && told !== null && typeof told !== 'boolean') {
            throw new TypeError(`${field} is no yes or no`);
        }
    }
    return {
        error: text(read.error, 'error') ?? '',
        errors: text(read.errors, 'errors') ?? '',
        exit: typeof exit === 'number' ? exit : 0,
        output: text(read.output, 'output') ?? '',
        refused: refused === true,
        unsupervised: unsupervised === true,
    };
}
