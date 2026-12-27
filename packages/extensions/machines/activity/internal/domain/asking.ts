import { macMemory } from './reading.ts';
import type { System } from './reading.ts';

// value: the parts of one reading of a machine, each said by a program of its own there.
export type Part = 'disk' | 'load' | 'memory' | 'processors' | 'received' | 'written';

// value: what each system is asked for each part, in this order. A Mac's disk is the volume its data is on, never its
// root, which is the sealed volume of the system and holds no file the owner writes.
export const asked: Readonly<Record<System, Readonly<Record<Part, string>>>> = {
    linux: {
        processors: 'nproc',
        load: 'cat /proc/loadavg',
        memory: 'cat /proc/meminfo',
        disk: 'df -Pk /',
        written: 'cat /proc/diskstats',
        received: 'cat /proc/net/dev',
    },
    macos: {
        processors: 'sysctl -n hw.ncpu',
        load: 'sysctl -n vm.loadavg',
        memory: `sysctl -n ${macMemory.join(' ')}`,
        disk: 'df -Pk /System/Volumes/Data',
        written: 'ioreg -r -c IOBlockStorageDriver -k Statistics',
        received: 'netstat -ib',
    },
};

// value: the program that says which system a machine runs, asked before any part.
export const naming = 'uname -s';

function told(commands: Readonly<Record<Part, string>>): readonly string[] {
    return Object.entries(commands).map(([part, command]) => `${command}; mark ${part} $?`);
}

// invariant: a machine is read by one program, its shell, which runs the others there: a run is dear, a whole process
// of the hypervisor for a guest. Each answer is closed by a mark with its name and the status it ended with, so one
// that fails leaves the others; the system is told by what `uname -s` says, and one no meter reads is asked no more.
export const reading = [
    'exec 2>/dev/null',
    'export LC_ALL=C',
    String.raw`mark() { printf '\n== %s %s\n' "$1" "$2"; }`,
    `system=$(${naming}); ended=$?`,
    'echo "$system"; mark kernel "$ended"',
    'case $system in',
    'Linux)',
    ...told(asked.linux),
    ';;',
    'Darwin)',
    ...told(asked.macos),
    ';;',
    'esac',
    'exit 0',
].join('\n');

// value: what one program said, and the status it ended with.
export type Answer = { readonly exit: number; readonly said: string };

const mark = /^== (?<name>[a-z]+) (?<exit>\d+)$/u;

// invariant: an answer is what is between two marks; one whose mark is not there was cut, and is not read.
export function cut(output: string): ReadonlyMap<string, Answer> {
    const answers = new Map<string, Answer>();
    let lines: string[] = [];
    for (const line of output.split('\n')) {
        const { exit, name } = mark.exec(line)?.groups ?? {};
        if (name === undefined) {
            lines.push(line);
            continue;
        }
        answers.set(name, { exit: Number(exit), said: lines.join('\n') });
        lines = [];
    }
    return answers;
}
