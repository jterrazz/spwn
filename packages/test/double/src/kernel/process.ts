import type { Actor } from '../fs/inodes.ts';
import { unheld } from './answers.ts';
import type { Descriptors } from './opened.ts';

// value: a process of the machine: who it runs as, its groups, the mask its files are made under, and its number.
export interface ProcessOptions {
    readonly gid?: number;
    readonly groups?: readonly number[];
    readonly pid?: number;
    readonly uid: number;
    readonly umask?: number;
}

// value: what a handed process lets go at its end: a descriptor, or a listener.
export type Releasable =
    | { readonly fd: number }
    | { readonly listener: { readonly stop: () => void } };

export function actorOf(given: ProcessOptions): Actor {
    const gid = given.gid ?? given.uid;
    return {
        gid,
        groups: given.groups ?? [gid],
        uid: given.uid,
        umask: given.umask ?? 0o022,
    };
}

// value: what a process says of itself: who it is, what it lets go of when it ends, and the streams that are not held.
// Its end lets go of what it was handed, the last first, then throws, its code the cause, as the real kernel's end
// does in a proof's process: what it was not handed stays as it was.
export function selfOf(
    actor: Actor,
    pid: number,
    held: { readonly descriptors: Descriptors; readonly releasing: Releasable[] },
) {
    const { descriptors, releasing } = held;
    return {
        executable: '/usr/local/bin/spwn',
        exit: (code: number): never => {
            for (const handle of releasing.splice(0).toReversed()) {
                if ('fd' in handle) {
                    descriptors.close(handle.fd);
                } else {
                    handle.listener.stop();
                }
            }
            throw new Error(`the emulated process ended with ${String(code)}`, { cause: code });
        },
        gid: actor.gid,
        held: () => unheld('the stream a process is held by'),
        pid,
        releaseAtExit: (handle: Releasable) => {
            releasing.push(handle);
        },
        shown: () => unheld('the terminal of a process'),
        signalled: (_among: readonly string[], _handler: (signal: never) => void) => () =>
            undefined,
        standard: () => unheld('the standard streams of a process'),
        typed: () => unheld('what is typed at the terminal of a process'),
        uid: actor.uid,
    };
}
