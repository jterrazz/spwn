import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guests as Port, Said, Shell } from '../../../internal/application/gateway/guest.ts';
import {
    back,
    before,
    discard,
    hello,
    programPath,
    replace,
    staged,
    sum,
    swap,
    write,
} from '../../../internal/domain/program.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a program as the model of a guest runs one: bytes that begin with `spwn-next ` answer the version after it,
// any other bytes are no program it can run.
export function built(version: string): Uint8Array {
    return encoder.encode(`spwn-next ${version}\n`);
}

function said(exit: number, output = '', errors = ''): Said {
    return { errors, exit, output: encoder.encode(output) };
}

function same(one: readonly string[], other: readonly string[]): boolean {
    return one.length === other.length && one.every((word, at) => word === other[at]);
}

async function digest(bytes: Uint8Array): Promise<string> {
    const summed = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return [...summed].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: a guest held in memory: the files of the home the engine logs in as, the host key print it answers with,
// and what it was asked. `cut` keeps only the first half of what a write is handed, as a connection dropped midway;
// `lies` answers a sum of other bytes; `breaks` names the steps that exit 1, `swap` or `back`; `mute` answers no hello
// from a program put in place, as one that hangs; `leave` is called when a program put in place is asked its version,
// as the caller giving up then, and a command asked under a context that ended is refused.
export class Guest implements Shell {
    breaks = new Set<string>();
    cut = false;
    leave: (() => void) | undefined;
    lies = false;
    mute = false;
    readonly print: string;
    readonly asked: (readonly string[])[] = [];
    readonly ran: string[] = [];
    readonly #files = new Map<string, Uint8Array>();
    #swapped = false;

    constructor(print: string) {
        this.print = print;
    }

    lay(path: string, content: Uint8Array): this {
        this.#files.set(path, content);
        return this;
    }

    // value: the files of its home, by path, sorted.
    files(): Readonly<Record<string, string>> {
        return Object.fromEntries(
            [...this.#files.entries()]
                .toSorted(([one], [other]) => (one < other ? -1 : 1))
                .map(([path, bytes]) => [path, decoder.decode(bytes)]),
        );
    }

    async close(): Promise<void> {
        await Promise.resolve();
    }

    // invariant: the model answers the words of the program's steps alone, as `domain` writes them; any other command
    // exits 127, as a shell does for a program it does not have.
    async run(context: Context, words: readonly string[], input?: Uint8Array): Promise<Said> {
        if (context.signal.aborted) {
            throw new Error('context canceled');
        }
        this.asked.push([...words]);
        if (same(words, hello())) {
            return this.#hello();
        }
        if (same(words, write())) {
            const given = input ?? new Uint8Array();
            this.#files.set(staged, this.cut ? given.slice(0, Math.floor(given.length / 2)) : given.slice());
            return said(0);
        }
        if (same(words, sum('linux')) || same(words, sum('macos'))) {
            return await this.#summed();
        }
        if (same(words, swap())) {
            return this.#swap(true);
        }
        if (same(words, replace())) {
            return this.#swap(false);
        }
        if (same(words, back())) {
            return this.#back();
        }
        if (same(words, discard())) {
            this.#files.delete(staged);
            return said(0);
        }
        return said(127, '', `sh: ${words[0] ?? ''}: not found\n`);
    }

    async #summed(): Promise<Said> {
        const found = this.#files.get(staged);
        if (found === undefined) {
            return said(1, '', 'no such file\n');
        }
        const bytes = this.lies ? new Uint8Array([...found, 0x21]) : found;
        return said(0, `${await digest(bytes)}  ${staged}\n`);
    }

    #swap(keepBefore: boolean): Said {
        if (keepBefore && this.breaks.has('swap')) {
            return said(1, '', 'mv: cannot move\n');
        }
        const current = this.#files.get(programPath);
        if (keepBefore && current !== undefined) {
            this.#files.set(before, current);
        }
        this.#files.set(programPath, this.#files.get(staged) ?? new Uint8Array());
        this.#files.delete(staged);
        this.#swapped = true;
        return said(0);
    }

    #back(): Said {
        if (this.breaks.has('back')) {
            return said(1, '', 'mv: cannot move\n');
        }
        const kept = this.#files.get(before);
        if (kept === undefined) {
            this.#files.delete(programPath);
        } else {
            this.#files.set(programPath, kept);
            this.#files.delete(before);
        }
        return said(0);
    }

    #hello(): Said {
        this.ran.push(programPath);
        const program = this.#files.get(programPath);
        if (program === undefined) {
            return said(127, '', `sh: ${programPath}: not found\n`);
        }
        if (this.#swapped && this.mute) {
            throw new Error('the hello was cut by its time');
        }
        if (this.#swapped && this.leave !== undefined) {
            this.leave();
            throw new Error('context canceled');
        }
        const text = decoder.decode(program);
        if (!text.startsWith('spwn-next ')) {
            return said(126, '', 'exec format error\n');
        }
        return said(0, text.slice('spwn-next '.length));
    }
}

// value: the guests of a Mac held in memory, by the machine's name: the print pinned for each on this Mac, and each
// guest answering with its own print; the pins read and the dials made, by name.
export class Guests {
    pins: ReadonlyMap<string, string>;
    readonly dialed: string[] = [];
    readonly pinned: string[] = [];
    readonly #of: ReadonlyMap<string, Guest>;

    constructor(pins: ReadonlyMap<string, string>, of: ReadonlyMap<string, Guest>) {
        this.pins = pins;
        this.#of = of;
    }

    // invariant: a dial is answered only when the guest of that name answers with the print dialed under, as ssh holds
    // the host key to its pin; any other answer is refused before anything runs there.
    port(): Port {
        return {
            dial: async (_context, name, fingerprint) => {
                this.dialed.push(name);
                const guest = this.#of.get(name);
                if (guest === undefined) {
                    throw new Error('no route to the guest');
                }
                if (guest.print !== fingerprint) {
                    throw new Error('the guest answered with another host key than the one pinned for it');
                }
                return await Promise.resolve(guest);
            },
            pinned: async (_context, name) => {
                this.pinned.push(name);
                return await Promise.resolve(this.pins.get(name) ?? '');
            },
        };
    }
}
