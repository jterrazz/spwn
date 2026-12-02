import { constants as system, userInfo } from 'node:os';
import { isatty } from 'node:tty';

import type { Account, Answer, Child, Exit, Sent, Spawn } from '../../../contract/kernel.ts';
import { done, settled } from './answered.ts';
import type { Numbering } from './answered.ts';

// invariant: a program is started from a path from the root alone, never looked up on a PATH, this process's or the
// one it is handed, so what runs is what was named; its environment is the one handed, whole, and its folder the one
// given: nothing of this process's own is changed to start it. Started in a session of its own, it leads its group
// and has no terminal; otherwise it stays in this process's group. A program at the terminal is handed this process's
// three streams and has none of its own to read.

type Started = ReturnType<
    typeof Bun.spawn<'inherit' | 'pipe', 'inherit' | 'pipe', 'inherit' | 'pipe'>
>;

const ended: Uint8Array | undefined = undefined;

// value: the next bytes of a stream of a program, nothing once it ended or when the program has none of its own.
function reading(
    stream: number | ReadableStream<Uint8Array> | undefined,
): () => Promise<Uint8Array | undefined> {
    if (stream === undefined || typeof stream === 'number') {
        return async () => await Promise.resolve(ended);
    }
    const reader = stream.getReader();
    return async () => {
        const next = await reader.read();
        return next.done ? ended : next.value;
    };
}

async function exited(started: Started): Promise<Exit> {
    const code = await started.exited;
    const signal = started.signalCode;
    return signal === null ? { code } : { signal: String(signal) };
}

function child(started: Started, numbered: Numbering['numbered']): Child {
    const input = typeof started.stdin === 'object' ? started.stdin : undefined;
    return {
        end: async () => {
            if (input !== undefined) {
                await input.end();
            }
        },
        errors: reading(started.stderr),
        exited: exited(started),
        output: reading(started.stdout),
        pid: started.pid,
        write: async (bytes) => {
            if (input === undefined) {
                return { errno: system.errno.EBADF };
            }
            try {
                return { value: await input.write(bytes) };
            } catch (error) {
                return { errno: numbered(error) };
            }
        },
    };
}

export async function spawned(
    numbered: Numbering['numbered'],
    spawn: Spawn,
): Promise<Answer<Child>> {
    if (!spawn.program.startsWith('/') || spawn.folder?.startsWith('/') === false) {
        return { errno: system.errno.EINVAL };
    }
    const streams = spawn.streams === 'piped' ? 'pipe' : 'inherit';
    return await settled(numbered, () =>
        child(
            Bun.spawn([spawn.program, ...spawn.args], {
                ...(spawn.folder === undefined ? {} : { cwd: spawn.folder }),
                detached: spawn.session,
                env: { ...spawn.environment },
                stderr: streams,
                stdin: streams,
                stdout: streams,
            }),
            numbered,
        ),
    );
}

// value: a signal sent to a process, or to the group it leads when its number is below zero.
export async function killed(
    numbered: Numbering['numbered'],
    pid: number,
    signal: Sent,
): Promise<Answer<undefined>> {
    return await done(numbered, () => process.kill(pid, signal));
}

export async function terminal(fd: number): Promise<Answer<boolean>> {
    return await Promise.resolve({ value: Number.isInteger(fd) && fd >= 0 && isatty(fd) });
}

// value: the account of this process as the system's list of users holds it, never as HOME says.
export async function account(numbered: Numbering['numbered']): Promise<Answer<Account>> {
    return await settled(numbered, () => {
        const listed = userInfo();
        return { home: listed.homedir, name: listed.username };
    });
}
