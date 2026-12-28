import { closeSync, constants as files, openSync } from 'node:fs';
import { constants as system } from 'node:os';
import { isatty } from 'node:tty';

import type { Answer, Child, Exit, Sent, Spawn } from '../../../contract/kernel.ts';
import { done, settled } from './answered.ts';
import type { Numbering } from './answered.ts';

// invariant: a program is started from a path from the root alone, never looked up on a PATH, this process's or the
// one it is handed, so what runs is what was named; its environment is the one handed, whole, and its folder the one
// given: nothing of this process's own is changed to start it. A variable whose name is empty or holds `=` cannot be
// handed as it is written, `NAME=value`, so an environment holding one is refused and nothing is started. Started in a session of its own, it leads its group
// and has no terminal; otherwise it stays in this process's group. A program at the terminal is handed this process's
// three streams and has none of its own to read.

type Started = ReturnType<
    typeof Bun.spawn<'inherit' | 'pipe', 'inherit' | 'pipe', 'inherit' | 'pipe'>
>;

const ended: Uint8Array | undefined = undefined;

// value: the next bytes of a stream of a program, nothing once it ended, was let go, or when the program has none of
// its own; and its letting go, which closes this process's end of it, a read waiting on it then answering nothing.
function reading(stream: number | ReadableStream<Uint8Array> | undefined): {
    readonly close: () => Promise<void>;
    readonly next: () => Promise<Uint8Array | undefined>;
} {
    if (stream === undefined || typeof stream === 'number') {
        return {
            close: async () => {
                await Promise.resolve();
            },
            next: async () => await Promise.resolve(ended),
        };
    }
    const reader = stream.getReader();
    return {
        close: async () => {
            await reader.cancel();
        },
        next: async () => {
            const next = await reader.read();
            return next.done ? ended : next.value;
        },
    };
}

async function exited(started: Started): Promise<Exit> {
    const code = await started.exited;
    const signal = started.signalCode;
    return signal === null ? { code } : { signal: String(signal) };
}

function child(started: Started, numbered: Numbering['numbered']): Child {
    const input = typeof started.stdin === 'object' ? started.stdin : undefined;
    const output = reading(started.stdout);
    const errors = reading(started.stderr);
    return {
        close: async () => {
            await Promise.all([output.close(), errors.close()]);
        },
        end: async () => {
            if (input !== undefined) {
                await input.end();
            }
        },
        errors: errors.next,
        exited: exited(started),
        output: output.next,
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

// invariant: a file a program writes on is opened here once, never through a link, and this process's descriptor of it
// is let go once the program was started or refused: the program alone holds it, so it outlives this process.
function begun(spawn: Spawn): Started {
    const streams = spawn.streams === 'piped' ? 'pipe' : 'inherit';
    const onto =
        spawn.onto === undefined
            ? undefined
            : openSync(spawn.onto, files.O_RDWR + files.O_NOFOLLOW);
    try {
        return Bun.spawn([spawn.program, ...spawn.args], {
            ...(spawn.folder === undefined ? {} : { cwd: spawn.folder }),
            detached: spawn.session,
            env: { ...spawn.environment },
            stderr: streams,
            stdin: onto ?? streams,
            stdout: streams,
        });
    } finally {
        if (onto !== undefined) {
            closeSync(onto);
        }
    }
}

export async function spawned(
    numbered: Numbering['numbered'],
    spawn: Spawn,
): Promise<Answer<Child>> {
    const unwritable = Object.keys(spawn.environment).some(
        (name) => name === '' || name.includes('='),
    );
    if (
        unwritable ||
        !spawn.program.startsWith('/') ||
        spawn.folder?.startsWith('/') === false ||
        spawn.onto?.startsWith('/') === false
    ) {
        return { errno: system.errno.EINVAL };
    }
    return await settled(numbered, () => child(begun(spawn), numbered));
}

// invariant: a signal is sent to one process, or to the group one leads when its number is below zero, named by a
// whole number: 0 (this process's own group) and -1 (every process this user may signal) are refused as an argument
// the system refuses, and so is what is no whole number, never coerced to one. The first process of the system (1) is
// only asked whether it is there, with no signal: the system's answer, EPERM to a user, says it is alive.
export async function killed(
    numbered: Numbering['numbered'],
    pid: number,
    signal: Sent,
): Promise<Answer<undefined>> {
    if (!Number.isInteger(pid) || pid === 0 || pid === -1 || (pid === 1 && signal !== 0)) {
        return { errno: system.errno.EINVAL };
    }
    return await done(numbered, () => process.kill(pid, signal));
}

export async function terminal(fd: number): Promise<Answer<boolean>> {
    return await Promise.resolve({ value: Number.isInteger(fd) && fd >= 0 && isatty(fd) });
}
