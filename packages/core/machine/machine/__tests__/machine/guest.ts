import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Said } from '../../internal/application/gateway/guest.ts';
import type { Program } from '../../internal/application/program.ts';
import {
    back,
    before,
    discard,
    hello,
    programPath,
    replace,
    runnable,
    staged,
    sum,
    swap,
    write,
} from '../../internal/domain/program.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a program as the model of a guest runs one: its bytes answer the version after `spwn-next `.
export function built(version: string): Uint8Array {
    return encoder.encode(`spwn-next ${version}\n`);
}

// value: a program of this build as a keep is handed it: its bytes lent on each call, the sum its build recorded for
// them (theirs unless a proof hands another), and the version it answers; `reads` counts the calls.
export function shippedOf(
    version: string,
    bytes: Uint8Array = built(version),
    recorded: string = createHash('sha256').update(bytes).digest('hex'),
): Program & { readonly reads: () => number } {
    let reads = 0;
    return {
        lend: async <T>(use: (lent: Uint8Array) => Promise<T>) => {
            reads += 1;
            return await use(bytes);
        },
        reads: () => reads,
        sum: recorded,
        version,
    };
}

function said(exit: number, output = '', errors = ''): Said {
    return { errors, exit, output: encoder.encode(output) };
}

function same(one: readonly string[], other: readonly string[]): boolean {
    return one.length === other.length && one.every((word, at) => word === other[at]);
}

function digest(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: a guest held in memory, the shell a keep is handed: the files of the home the engine logs in as, the host key
// print it answers with, and what it was asked. `cut` keeps only the first half of what a write is handed, as a
// connection dropped midway; `lies` answers a sum of other bytes; `breaks` names the steps that exit 1, `swap` or
// `back`; `refuses` is what a write that leaves half of its bytes says, as a disk that fills; `mute` answers no hello from a program put in place, as one that hangs; `sealed` lets no program run, until it is let run or for good; `leave` is called when a program put
// in place is asked its version, as the caller giving up then, and a command asked under a context that ended is
// refused. Any other command exits 127, as a shell does for a program it does not have.
export class Guest {
    breaks = new Set<string>();
    // value: how many times a keep closed its session.
    closed = 0;
    cut = false;
    leave: (() => void) | undefined;
    lies = false;
    mute = false;
    refuses = '';
    sealed: 'always' | 'once' | undefined;
    readonly asked: (readonly string[])[] = [];
    readonly print: string;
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
        this.closed += 1;
        await Promise.resolve();
    }

    async run(
        context: Context,
        words: readonly string[],
        input?: AsyncIterable<Uint8Array> | Uint8Array,
    ): Promise<Said> {
        if (context.signal.aborted) {
            throw new Error('context canceled');
        }
        const given = input instanceof Uint8Array ? input : new Uint8Array();
        this.asked.push([...words]);
        if (same(words, sum('linux')) || same(words, sum('macos'))) {
            return await this.#summed(staged);
        }
        if (
            same(words, ['sha256sum', programPath]) ||
            same(words, ['shasum', '-a', '256', programPath])
        ) {
            return await this.#summed(programPath);
        }
        const steps: readonly (readonly [readonly string[], () => Said])[] = [
            [hello(), () => this.#hello()],
            [write(), () => this.#write(given)],
            [swap(), () => this.#swap(true)],
            [replace(), () => this.#swap(false)],
            [back(), () => this.#back()],
            [discard(), () => this.#discard()],
            [runnable(), () => this.#unsealed()],
        ];
        const step = steps.find(([asked]) => same(words, asked));
        return step === undefined ? said(127, '', `sh: ${words[0] ?? ''}: not found\n`) : step[1]();
    }

    #write(given: Uint8Array): Said {
        this.#files.set(
            staged,
            this.cut || this.refuses !== ''
                ? given.slice(0, Math.floor(given.length / 2))
                : given.slice(),
        );
        return this.refuses === '' ? said(0) : said(1, '', this.refuses);
    }

    #unsealed(): Said {
        this.sealed = this.sealed === 'always' ? this.sealed : undefined;
        return said(0);
    }

    #discard(): Said {
        this.#files.delete(staged);
        return said(0);
    }

    async #summed(path: string): Promise<Said> {
        const found = this.#files.get(path);
        if (found === undefined) {
            return said(1, '', 'no such file\n');
        }
        const bytes = this.lies ? new Uint8Array([...found, 0x21]) : found;
        return await Promise.resolve(said(0, `${digest(bytes)}  ${path}\n`));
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
        if (this.sealed !== undefined) {
            return said(126, '', `sh: ${programPath}: Permission denied\n`);
        }
        if (this.#swapped && this.mute) {
            throw new Error('the hello was cut by its time');
        }
        if (this.#swapped && this.leave !== undefined) {
            this.leave();
            throw new Error('context canceled');
        }
        const text = decoder.decode(program);
        return text.startsWith('spwn-next ')
            ? said(0, text.slice('spwn-next '.length))
            : said(126, '', 'exec format error\n');
    }
}
