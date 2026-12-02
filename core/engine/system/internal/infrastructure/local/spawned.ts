import { constants as system, userInfo } from 'node:os';
import { isatty } from 'node:tty';

import type {
    Account,
    Answer,
    Child,
    Exit,
    Sent,
    Spawn,
} from '../../../contract/kernel.ts';
import { done, settled } from './answered.ts';
import type { Numbering } from './answered.ts';

// invariant: a program is started from a path from the root alone, never looked up on a PATH, this process's or the
// one it is handed, so what runs is what was named; its environment is the one handed, whole, and its folder the one
// given: nothing of this process's own is changed to start it. Started in a session of its own, it leads its group
// and has no terminal; otherwise it stays in this process's group. A program at the terminal is handed this process's
// three streams and has none of its own to read.

// value: the next bytes of a stream of a program, nothing once it ended or when the program has none of its own.
function reading(stream: ReadableStream<Uint8Array> | number | undefined): () => Promise<Uint8Array | undefined> {
    if (stream === undefined || typeof stream === 'number') {
        return async () => await Promise.resolve(undefined);
    }
    const reader = stream.getReader();
    return async () => {
        const next = await reader.read();
        return next.done ? undefined : next.value;
    };
}

function exitOf(code: number | null, signal: string | null): Exit {
    return signal === null ? { code: code ?? 0 } : { signal };
}

type Started = ReturnType<typeof Bun.spawn<'pipe' | 'inherit', 'pipe' | 'inherit', 'pipe' | 'inherit'>>;

function child(started: Started, numbered: Numbering['numbered']): Child {
    const input = typeof started.stdin === 'object' ? started.stdin : undefined;
    return {
        end: () => {
            void input?.end();
        },
        errors: reading(started.stderr),
        exited: started.exited.then(() => exitOf(started.exitCode, started.signalCode)),
        output: reading(started.stdout),
        pid: started.pid,
        write: async (bytes) =>
            input === undefined
                ? { errno: system.errno.EBADF }
                : await settled(numbered, () => input.write(bytes)),
    };
}

export function spawned(numbered: Numbering['numbered']): (spawn: Spawn) => Promise<Answer<Child>> {
    return async (spawn) => {
        if (!spawn.program.startsWith('/') || (spawn.folder !== undefined && !spawn.folder.startsWith('/'))) {
            return { errno: system.errno.EINVAL };
        }
        const streams = spawn.streams === 'piped' ? 'pipe' : 'inherit';
        return await settled(numbered, () =>
            child(
                Bun.spawn([spawn.program, ...spawn.args], {
                    cwd: spawn.folder,
                    detached: spawn.session,
                    env: { ...spawn.environment },
                    stderr: streams,
                    stdin: streams,
                    stdout: streams,
                }),
                numbered,
            ),
        );
    };
}

// value: a signal sent to a process, or to the group it leads when its number is below zero; none asks whether it is
// there, a process of another user's being there and not this one's to signal.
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
