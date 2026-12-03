import type { Line } from '@spwn/core/engine/engine';
import type { Held, Local } from '@spwn/core/engine/system/contract';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { foreign } from './modes.ts';
import type { Log as Writer } from './serve.ts';

// value: the log the engine writes in its own folder, and the one it moved aside when that grew past `logBytes`.
export const logFolder = 'logs';
export const logFile = 'engine.log';
export const logOlder = 'engine.1.log';
export const logBytes = 1_048_576;

// value: how often a follow looks for the lines written since, in milliseconds, when none is handed.
const every = 200;

// value: the log the engine writes to, the end of every line handed until now written, and its closing once every
// line handed is written.
export type Written = Writer & {
    readonly closed: () => Promise<void>;
    readonly written: () => Promise<void>;
};

async function done(): Promise<void> {
    await Promise.resolve();
}

// invariant: the log is opened in the held folder through its descriptor: the folder `logs` made 0700 and opened with
// no link followed, then the file opened to be written at its end, made 0600 and opened with no link followed; each
// must say its owner's alone, a folder at 0700 and a regular file of one name. A log that grew past `logBytes` is moved
// aside to `logOlder` first, through the same descriptor, and so is one that grew past it during the engine's life:
// once a life wrote more than `logBytes` to one file, the file is closed and opened again by the same checks, which move
// it aside; a file refused then writes no line more. Lines are written in the order they are handed, one at a time, and
// one the system refuses is lost. A log handed already is written to as it is, and no file is opened.
export async function logged(folder: Held, given?: Writer): Promise<FailureError | Written> {
    if (given !== undefined) {
        return { closed: done, write: given.write, written: done };
    }
    const inner = await folder.within(logFolder, true);
    if (inner === undefined || typeof inner === 'string') {
        return foreign.of(`${folder.path}: ${inner ?? `${logFolder} was not made`}`);
    }
    const aside = { older: logOlder, past: logBytes };
    const first = await inner.appended(logFile, aside);
    if (typeof first === 'string') {
        await inner.close();
        return foreign.of(`${folder.path}: ${first}`);
    }
    let file: Awaited<ReturnType<typeof inner.appended>> = first;
    let since = 0;
    const encoder = new TextEncoder();
    const after = async (before: Promise<void>, line: string): Promise<void> => {
        await before;
        if (typeof file === 'string') {
            return;
        }
        const bytes = encoder.encode(line);
        try {
            await file.write(bytes);
        } catch {
            return;
        }
        since += bytes.length;
        if (since > logBytes) {
            await file.close();
            file = await inner.appended(logFile, aside);
            since = 0;
        }
    };
    let tail = Promise.resolve();
    return {
        closed: async () => {
            await tail;
            if (typeof file !== 'string') {
                await file.close();
            }
            await inner.close();
        },
        write: (line) => {
            tail = after(tail, line);
        },
        written: async () => {
            await tail;
        },
    };
}

// value: how far a file of the log was read: which file it was, and the bytes of whole lines read in it.
type Mark = {
    readonly file?: { readonly dev: bigint; readonly ino: bigint };
    readonly offset: number;
};

// value: the lines of the whole rows of a text, each its time, the part it is about and what it says, tab apart; a
// row with no tab is none.
function lines(text: string): readonly Line[] {
    return text.split('\n').flatMap((row) => {
        const cut = row.indexOf('\t');
        if (cut === -1) {
            return [];
        }
        const rest = row.slice(cut + 1);
        const next = rest.indexOf('\t');
        return [
            next === -1
                ? { at: row.slice(0, cut), from: rest, says: '' }
                : { at: row.slice(0, cut), from: rest.slice(0, next), says: rest.slice(next + 1) },
        ];
    });
}

// value: the log the engine writes in the folder of the program's state, read through the folder held, and how often
// a follow looks for the lines written since, with the wait it looks on.
export class Log {
    readonly #every: number;
    readonly #folder: Held;
    readonly #wait: Local['wait'];

    constructor(given: {
        readonly every?: number;
        readonly folder: Held;
        readonly wait: Local['wait'];
    }) {
        this.#every = given.every ?? every;
        this.#folder = given.folder;
        this.#wait = given.wait;
    }

    file(): string {
        return join(this.#folder.path, logFolder, logFile);
    }

    // invariant: the log is read as it is written, through the descriptor of the held folder and with no link
    // followed, the older file first; a folder not made yet holds no line, and nothing is written to read it. A follow
    // reads the file again at each tick from where it stopped, a whole line at a time; a file that is no longer the
    // one it read, or that is shorter, is read from its start.
    async read(
        context: Context,
        follow: boolean,
        each: (lines: readonly Line[]) => void,
    ): Promise<void> {
        const older = await this.from(logOlder, { offset: 0 });
        const now = await this.from(logFile, { offset: 0 });
        each([...older.lines, ...now.lines]);
        if (!follow) {
            return;
        }
        let at = now.mark;
        while (!context.signal.aborted) {
            await this.#wait(this.#every, context.signal);
            if (context.signal.aborted) {
                return;
            }
            const read = await this.from(logFile, at);
            at = read.mark;
            if (read.lines.length > 0) {
                each(read.lines);
            }
        }
    }

    private async from(
        name: string,
        was: Mark,
    ): Promise<{ readonly lines: readonly Line[]; readonly mark: Mark }> {
        const inner = await this.#folder.within(logFolder, false);
        if (inner === undefined) {
            return { lines: [], mark: { offset: 0 } };
        }
        if (typeof inner === 'string') {
            throw foreign.of(`${this.#folder.path}: ${inner}`);
        }
        let whole: Awaited<ReturnType<typeof inner.read>>;
        try {
            whole = await inner.read(name);
        } finally {
            await inner.close();
        }
        if (whole === undefined) {
            return { lines: [], mark: { offset: 0 } };
        }
        if (typeof whole === 'string') {
            throw foreign.of(`${join(this.#folder.path, logFolder, name)}: not a log of its own`);
        }
        const same =
            was.file !== undefined &&
            was.file.dev === whole.file.dev &&
            was.file.ino === whole.file.ino &&
            whole.bytes.length >= was.offset;
        const offset = same ? was.offset : 0;
        const rest = whole.bytes.subarray(offset);
        const end = rest.lastIndexOf(0x0a) + 1;
        return {
            lines: lines(new TextDecoder().decode(rest.subarray(0, end))),
            mark: { file: whole.file, offset: offset + end },
        };
    }
}
