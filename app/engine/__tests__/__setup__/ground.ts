import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Held, Local } from '@spwn/core/engine/system/contract';
import {
    mkdirSync,
    mkdtempSync,
    realpathSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { Process } from '../../engine.ts';

// value: a trusted folder held by its descriptor, the folder of another program's state beside it, and the names
// each is reached by: the state, where the folder stands until a link is swapped in, and the place it is moved aside.
export type Ground = {
    readonly aside: string;
    readonly folder: Held;
    readonly local: Local;
    readonly p: Process;
    readonly theirs: string;
};

const made: string[] = [];

// invariant: a folder that holds an engine's socket is made in `/tmp` resolved and removed when the proof ends, never
// in the temporary folder of the test: on macOS that path is long enough to put the socket past the 104 bytes its path
// may hold.
export function short(): string {
    const folder = realpathSync(mkdtempSync('/tmp/e'));
    made.push(folder);
    return folder;
}

export function cleared(): void {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

// value: the system over the real kernel, as the shipped engine composes it, but for the process's end: a proof's
// process is not ended, it throws what its end was asked with.
export const real = createSystem(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
);

// value: the system opened as the engine's start opens it, for a state folder in a home of the proof's own.
export async function local(home: string, state: string): Promise<Local> {
    const told = await real.opened(state, home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: the folder of a state held as an engine holds it, by a system of the proof's own.
export async function heldAt(home: string, state: string): Promise<Held> {
    const system = await local(home, state);
    const folder = await system.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return folder;
}

export async function grounded(): Promise<Ground> {
    const home = short();
    const state = join(home, 's');
    const theirs = join(home, 't');
    mkdirSync(theirs, { mode: 0o700 });
    writeFileSync(join(theirs, 'log'), 'theirs', { mode: 0o600 });
    const system = await local(home, state);
    const folder = await system.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return {
        aside: join(home, 'a'),
        folder,
        local: system,
        p: new Process({ calls: [], home, state }),
        theirs,
    };
}

export function swapped(ground: Ground): void {
    renameSync(ground.p.state, ground.aside);
    symlinkSync(ground.theirs, ground.p.state);
}

// value: what one connection to a socket reads back to the line asked on it, until the other end closes it.
export async function asked(path: string, line: string): Promise<string> {
    const decoder = new TextDecoder();
    const ended = Promise.withResolvers<string>();
    let read = '';
    const socket = await Bun.connect({
        socket: {
            close: () => {
                ended.resolve(read);
            },
            data: (_socket, chunk) => {
                read += decoder.decode(chunk);
            },
            end: (one) => {
                one.end();
            },
            error: () => {
                ended.resolve(read);
            },
        },
        unix: path,
    });
    if (line !== '') {
        socket.write(`${line}\n`);
    }
    return await ended.promise;
}

// value: a log the engine writes from its connections while a proof reads it.
export function kept(): { readonly lines: () => string; readonly write: (line: string) => void } {
    let written = '';
    return {
        lines: () => written,
        write: (line) => {
            written += line;
        },
    };
}
