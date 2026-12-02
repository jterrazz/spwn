import { refuse } from '../fs/refusal.ts';
import type { Actor } from '../fs/types.ts';
import { signalled } from './spawn.ts';
import { unproven } from './table.ts';
import type { Proc, Processes } from './table.ts';

// value: the signal a process or a group is sent, or none to ask whether it is there.
export type Sent = 0 | 'SIGINT' | 'SIGKILL' | 'SIGTERM';

// value: the process the kernel runs as, as the machine's table knows it.
export interface Own {
    readonly pgid: number;
    readonly pid: number;
    readonly sid: number;
}

// invariant: as the real kernel's `killed`: 0, -1, what is no whole number, and a signal to 1 are refused before the
// system is asked; the first process of the system is root's, so a user is refused it; a number no process of the
// machine holds names nothing, and a group none leads nothing either; this process is only asked whether it is there.
function refusedBefore(processes: Processes, actor: Actor, pid: number, signal: Sent): void {
    if (!Number.isInteger(pid) || pid === 0 || pid === -1 || (pid === 1 && signal !== 0)) {
        processes.took('kill/EINVAL');
        refuse('EINVAL');
    }
    if (pid === 1) {
        if (actor.uid === 0) {
            unproven('a kill of the first process by root');
        }
        processes.took('kill/EPERM-first');
        refuse('EPERM');
    }
}

function targetsOf(processes: Processes, pid: number): readonly Proc[] {
    if (pid < 0) {
        return processes.group(-pid);
    }
    const proc = processes.alive(pid);
    return proc === undefined ? [] : [proc];
}

export function kill(
    processes: Processes,
    who: { readonly actor: Actor; readonly own: Own },
    pid: number,
    signal: Sent,
): void {
    refusedBefore(processes, who.actor, pid, signal);
    if (pid === who.own.pid || pid === -who.own.pgid) {
        if (signal !== 0) {
            unproven('a signal this process sends itself or its own group');
        }
        processes.took('kill/asked');
        return;
    }
    const targets = targetsOf(processes, pid);
    if (targets.length === 0) {
        processes.took(pid > 0 ? 'kill/ESRCH' : 'kill/ESRCH-group');
        refuse('ESRCH');
    }
    if (targets.some((each) => each.uid !== who.actor.uid)) {
        unproven('a signal to a process of another user');
    }
    if (signal === 0) {
        processes.took('kill/asked');
        return;
    }
    processes.took(pid > 0 ? 'kill/signalled' : 'kill/group');
    for (const target of targets) {
        signalled(target, signal);
    }
}

// invariant: a process alive has its group and its session; this process has its own; a number no process holds
// names none; any other number no case has proven.
export function groupOf(
    processes: Processes,
    own: Own,
    pid: number,
    of: 'pgid' | 'sid',
): number {
    if (!Number.isInteger(pid) || pid <= 1) {
        unproven(`get${of} of ${String(pid)}`);
    }
    if (pid === own.pid) {
        processes.took(of === 'pgid' ? 'getpgid/group' : 'getsid/session');
        return own[of];
    }
    const proc = processes.alive(pid);
    if (proc === undefined) {
        if (of === 'sid') {
            unproven('getsid of a process not there');
        }
        processes.took('getpgid/ESRCH');
        refuse('ESRCH');
    }
    processes.took(of === 'pgid' ? 'getpgid/group' : 'getsid/session');
    return proc[of];
}
