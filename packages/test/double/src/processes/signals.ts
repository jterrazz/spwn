import type { Actor } from '../fs/inodes.ts';
import { refuse } from '../fs/refusal.ts';
import { signalled } from './spawn.ts';
import { highestPid, unproven } from './table.ts';
import type { Ending, Proc, Processes } from './table.ts';

// value: the signal a process or a group is sent, or none to ask whether it is there.
export type Sent = 0 | 'SIGINT' | Ending;

// value: the process the kernel runs as, as the machine's table knows it.
export interface Own {
    readonly pgid: number;
    readonly pid: number;
    readonly sid: number;
}

const sent = new Set<unknown>([0, 'SIGINT', 'SIGKILL', 'SIGTERM']);

// value: the ends the emulated kernel cases prove, by signal, by how the program is named, and by the program: a
// SIGKILL of `sleep 30` named alone (getpgid/a-program-in-a-session-leads-its-group, kill/a-program-outside-a-session-
// leads-no-group-to-signal), a SIGTERM of `cat` or `sleep 30` named alone (kill/a-terminate-ends-a-program-named-alone,
// kill/no-signal-asks-whether-a-process-is-there), and a SIGTERM of a group of `cat` (kill/a-terminate-ends-a-group-
// whole); any other end is refused.
const provenEnds = new Set([
    'SIGKILL alone /bin/sleep 30',
    'SIGTERM alone /bin/cat',
    'SIGTERM alone /bin/sleep 30',
    'SIGTERM group /bin/cat',
]);

function provenEnd(signal: Ending, alone: boolean, label: string): boolean {
    return provenEnds.has(`${signal} ${alone ? 'alone' : 'group'} ${label}`);
}

// invariant: as the real kernel's `killed`: 0, -1, what is no whole number, and a signal to 1 are refused before the
// system is asked; the first process of the system is root's, so a user is refused it.
function refusedBefore(processes: Processes, actor: Actor, pid: number, signal: Sent): void {
    if (!sent.has(signal)) {
        unproven(`the signal ${String(signal)}`);
    }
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

// invariant: a number this process may name is one of a program it started, or one past every system's highest pid,
// which names nothing; another process of the machine, a program another one started, a program a program started,
// or any other number below the highest pid, is refused: the real kernel may hold it alive.
function named(processes: Processes, own: Own, number: number): 'none' | Proc {
    if (processes.isKernel(number)) {
        unproven('a signal or a question to another process of the machine');
    }
    const proc = processes.known(number);
    if (proc === undefined) {
        return number > highestPid
            ? 'none'
            : unproven(
                  `a signal or a question to ${String(number)}, no program this process started`,
              );
    }
    if (proc.starter !== own.pid) {
        unproven(
            `a signal or a question to ${String(number)}, a program this process did not start`,
        );
    }
    if (!proc.alive && !proc.reaped) {
        unproven(
            `a signal or a question to ${String(number)}, a program that ended before its end was read`,
        );
    }
    return proc;
}

// invariant: a signal names a program this process started and waited for (ESRCH, kill/no-signal-asks-whether-a-
// process-is-there), one alive, or the group of one alive; a number past every system's highest pid is proven by
// getpgid alone, so a signal to it is refused.
function targetsOf(processes: Processes, own: Own, pid: number): readonly Proc[] {
    const leader = named(processes, own, Math.abs(pid));
    if (leader === 'none') {
        unproven(`a signal to ${String(pid)}, past every system's highest pid`);
    }
    if (pid > 0) {
        return leader.alive ? [leader] : [];
    }
    if (!leader.alive) {
        unproven('a signal to the group of a program waited for');
    }
    if (processes.unreaped(-pid).length > 0) {
        unproven('a signal to a group one of which ended before its end was read');
    }
    return processes.group(-pid);
}

function ended(processes: Processes, pid: number, targets: readonly Proc[], signal: Ending): void {
    const alone = pid > 0;
    const unanswered = targets.find((each) => !provenEnd(signal, alone, each.label));
    if (unanswered !== undefined) {
        unproven(
            alone
                ? `a ${signal} to ${unanswered.label}`
                : `a ${signal} to a group of ${unanswered.label}`,
        );
    }
    if (targets.some((each) => each.feed.unread)) {
        unproven('a signal to a program whose input holds bytes it may not have answered');
    }
    processes.took(alone ? 'kill/signalled' : 'kill/group');
    for (const target of targets) {
        signalled(target, signal);
    }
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
    if (signal === 'SIGINT') {
        unproven(pid < 0 ? 'an interrupt to a group' : 'an interrupt to a program named alone');
    }
    const targets = targetsOf(processes, who.own, pid);
    if (targets.length === 0) {
        processes.took(pid > 0 ? 'kill/ESRCH' : 'kill/ESRCH-group');
        refuse('ESRCH');
    }
    if (targets.some((each) => each.uid !== who.actor.uid)) {
        unproven('a signal to a process of another user');
    }
    if (signal === 0) {
        if (pid < 0) {
            unproven('a question to a group whose leader is alive');
        }
        processes.took('kill/asked');
        return;
    }
    ended(processes, pid, targets, signal);
}

// invariant: a program this process started in a session of its own and still alive has its group and its session
// (getpgid/a-program-in-a-session-leads-its-group); this process has its own; a number past every system's highest pid
// names none (the same case). A program started outside a session, or one that ended, no emulated case asks of.
export function groupOf(processes: Processes, own: Own, pid: number, of: 'pgid' | 'sid'): number {
    if (!Number.isInteger(pid) || pid <= 1) {
        unproven(`get${of} of ${String(pid)}`);
    }
    if (pid === own.pid) {
        processes.took(of === 'pgid' ? 'getpgid/group' : 'getsid/session');
        return own[of];
    }
    const proc = named(processes, own, pid);
    if (proc === 'none') {
        if (of === 'sid') {
            unproven('getsid of a process not there');
        }
        processes.took('getpgid/ESRCH');
        refuse('ESRCH');
    }
    if (!proc.alive || proc.sid !== proc.pid) {
        unproven(
            `get${of} of a program that ended, or that was started outside a session of its own`,
        );
    }
    processes.took(of === 'pgid' ? 'getpgid/group' : 'getsid/session');
    return proc[of];
}
