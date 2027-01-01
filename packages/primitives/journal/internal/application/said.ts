import { markedMachine } from '@spwn/core/kernel/call/marked';

import { done } from '../../contract/journal.ts';
import type { StoredAsked } from '../../contract/journal.ts';

// value: a command and a shell in another machine, one word for both: only the machine that asked could tell them apart.
const session = ['opened a session in', 'open a session in', 'a machine'] as const;

// value: each act a scope opens, as a machine did it, then as it could not, and what it is on when no machine is named.
const acts: Readonly<Record<string, readonly [did: string, could: string, on: string]>> = {
    'machines.cp': ['copied files with', 'copy files with', 'a machine'],
    'machines.create': ['created', 'create', 'a machine'],
    'machines.delete': ['deleted', 'delete', 'a machine'],
    'machines.edit': ['changed', 'change', 'a machine'],
    'machines.exec': session,
    'machines.restart': ['restarted', 'restart', 'a machine'],
    'machines.ssh': session,
    'machines.start': ['started', 'start', 'a machine'],
    'machines.stop': ['stopped', 'stop', 'a machine'],
    'operations.cancel': ['cancelled', 'cancel', 'an action'],
};

// value: a line asked by a machine in plain words: "machine dev started tmp-build", "machine dev could not delete lab, 12 times:
// it needs machines:manage". A call with no words of its own is said by its name.
export function saidOf(line: StoredAsked, times: string | undefined): string {
    const [did, could, on] = acts[line.call] ?? [`ran ${line.call} on`, `run ${line.call} on`, ''];
    const what = line.target ?? on;
    const between = line.call === 'machines.cp' && what.includes(' to ');
    const verb = line.outcome === done ? did : `could not ${could}`;
    const act = between ? verb.replace(/ with$/u, ' from') : verb;
    const said = what === '' ? act.replace(/ on$/u, '') : `${act} ${what}`;
    const often = times === undefined || times === '1' ? '' : `, ${times} times`;
    const lacked = line.needs === undefined ? '' : `: it needs ${line.needs}`;
    return `${markedMachine(line.machine)} ${said}${often}${lacked}`;
}
