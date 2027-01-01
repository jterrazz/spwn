import type { Line } from '@spwn/core/engine/engine';
import { interrupted } from '@spwn/core/engine/engine/contract/status';
import type { FileMark, Held, Local, Portion } from '@spwn/core/engine/system/contract';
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
        return { closed: done, spoken: new Map(), write: given.write, written: done };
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
        spoken: new Map(),
        write: (line) => {
            tail = after(tail, line);
        },
        written: async () => {
            await tail;
        },
    };
}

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

const same = (one: FileMark, other: FileMark): boolean =>
    one.file.dev === other.file.dev && one.file.ino === other.file.ino;

// value: the log the engine writes in the folder of the program's state, read through the folder held, and how often
// a follow looks for the lines written since, with the wait it looks on, and whether the engine that reads it ended.
export class Log {
    readonly #ended: () => boolean;
    readonly #every: number;
    readonly #folder: Held;
    readonly #wait: Local['wait'];

    constructor(given: {
        readonly ended?: () => boolean;
        readonly every?: number;
        readonly folder: Held;
        readonly wait: Local['wait'];
    }) {
        this.#ended = given.ended ?? (() => false);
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
    // one it read, or that is shorter, is read from its start, once what was left of the one moved aside is read. A
    // follow the end of its engine cuts tells the last lines, then says it was interrupted.
    async read(
        context: Context,
        follow: boolean,
        each: (lines: readonly Line[]) => void,
    ): Promise<void> {
        const older = await this.from(logOlder);
        const now = await this.from(logFile);
        each([...older.lines, ...now.lines]);
        if (!follow) {
            return;
        }
        let at = now.mark;
        for (;;) {
            if (!context.signal.aborted) {
                await this.#wait(this.#every, context.signal);
            }
            const ended = context.signal.aborted && this.#ended();
            if (context.signal.aborted && !ended) {
                return;
            }
            const read = await this.from(logFile, at);
            const told = [...(await this.left(at, read.mark)), ...read.lines];
            at = read.mark ?? at;
            if (told.length > 0) {
                each(told);
            }
            if (ended) {
                throw interrupted.of('');
            }
        }
    }

    // value: the lines a follow had not read of its file when another one took its place, none when it was not kept.
    private async left(was?: FileMark, now?: FileMark): Promise<readonly Line[]> {
        if (was === undefined || now === undefined || same(was, now)) {
            return [];
        }
        const older = await this.from(logOlder, was);
        return older.mark !== undefined && same(was, older.mark) ? older.lines : [];
    }

    private async from(
        name: string,
        was?: FileMark,
    ): Promise<{ readonly lines: readonly Line[]; readonly mark?: FileMark }> {
        const inner = await this.#folder.within(logFolder, false);
        if (inner === undefined) {
            return { lines: [] };
        }
        if (typeof inner === 'string') {
            throw foreign.of(`${this.#folder.path}: ${inner}`);
        }
        let part: Portion | string | undefined;
        try {
            part = await inner.read(name, was);
        } finally {
            await inner.close();
        }
        if (part === undefined) {
            return { lines: [] };
        }
        if (typeof part === 'string') {
            throw foreign.of(`${join(this.#folder.path, logFolder, name)}: not a log of its own`);
        }
        const end = part.bytes.lastIndexOf(0x0a) + 1;
        return {
            lines: end === 0 ? [] : lines(new TextDecoder().decode(part.bytes.subarray(0, end))),
            mark: { file: part.file, offset: part.offset + end },
        };
    }
}
