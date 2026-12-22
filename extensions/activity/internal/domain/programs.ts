import { linuxOver, macOver } from './reducing.ts';

// value: one program at work, all its processes together: the name a person knows, the share of every processor of the
// machine they use, in whole percent, and how many they are.
export type Program = { readonly name: string; readonly processes: number; readonly share: number };

// value: what the processors of a machine did over the seconds `over`: the share of them in use, by anything, the
// programs that used them, the heaviest first, and the share of the processes with no name to say. A Linux machine says
// more: the share its processes that wait would use, what no process still there accounts for, and the processes begun
// each second.
export type Load = {
    readonly over: number;
    readonly programs: readonly Program[];
    readonly unnamed: number;
    readonly used: number;
    readonly waits?: number;
    readonly missed?: number;
    readonly begun?: number;
};

type Process = { readonly name: string; readonly share: number };

const refused = 'the machine did not say its programs';

function whole(share: number): number {
    return Math.min(100, Math.round(share));
}

const longest = 40;

// invariant: a name is one line of at most forty letters: no control, direction or invisible mark, nor half a letter
// the kernel cut, is left in it, whoever named the file.
export function plain(name: string): string {
    const letters = Array.from(name.replaceAll(/[\p{C}\p{Zl}\p{Zp}\uFFFD]/gu, '').trim());
    return letters.length > longest
        ? `${letters.slice(0, longest - 1).join('')}…`
        : letters.join('');
}

function gathered(processes: readonly Process[]): Pick<Load, 'programs' | 'unnamed'> {
    const held = new Map<string, { processes: number; share: number }>();
    for (const { name, share } of processes) {
        const before = held.get(name) ?? { processes: 0, share: 0 };
        held.set(name, { processes: before.processes + 1, share: before.share + share });
    }
    const unnamed = whole(held.get('')?.share ?? 0);
    held.delete('');
    const programs = [...held]
        .toSorted(([, a], [, b]) => b.share - a.share)
        .map(([name, one]) => ({ name, processes: one.processes, share: whole(one.share) }));
    return { programs, unnamed };
}

// value: the processes a machine said, each on a line, its share out of `all` and its name.
function processesOf(lines: readonly string[], all: number): readonly Process[] {
    return lines.flatMap((line): Process[] => {
        const { name = '', used } =
            /^(?<used>\d+(?:\.\d+)?) ?(?<name>.*)$/u.exec(line)?.groups ?? {};
        return used === undefined ? [] : [{ name: plain(name), share: (Number(used) * 100) / all }];
    });
}

function summed(processes: readonly Process[]): number {
    return processes.reduce((sum, one) => sum + one.share, 0);
}

// value: the programs of a Mac, from what its reading says: its processors, then each process out of one processor.
export function macPrograms(said: string): Load {
    const [first = '', ...lines] = said.split('\n');
    const cores = Number(/^cores (?<cores>\d+)$/u.exec(first)?.groups?.cores ?? 0);
    const processes = processesOf(lines, cores * 100);
    if (cores < 1 || processes.length === 0) {
        throw new Error(refused);
    }
    return { ...gathered(processes), over: macOver, used: whole(summed(processes)) };
}

// value: the programs of a Linux machine, from what its reading says: what its processors did between two looks, then
// each process out of the ticks that passed.
export function linuxPrograms(said: string): Load {
    const [first = '', ...lines] = said.split('\n');
    const figures = /^cpu(?<all>(?: \d+){5})$/u.exec(first)?.groups?.all ?? '';
    const [passed = 0, free = 0, begun = 0, waited = 0, cores = 0] = figures
        .trim()
        .split(' ')
        .map(Number);
    if (passed < 1 || cores < 1) {
        throw new Error(refused);
    }
    const processes = processesOf(lines, passed);
    const used = ((passed - free) * 100) / passed;
    return {
        ...gathered(processes),
        begun: Math.round(begun / linuxOver),
        missed: whole(Math.max(0, used - summed(processes))),
        over: linuxOver,
        used: whole(used),
        waits: Math.round((waited * 50) / cores),
    };
}

// value: how many programs are named at most, the least share of the processors that is worth a name, in percent, and
// how many processes begun each second are many.
const most = 3;
const least = 5;
const many = 10;

export type Explained = { readonly programs: readonly Program[]; readonly why: string };

// value: why no program of a load is named, by what the reading knows, or that it could not be told.
function unexplained(load: Load, named: number, wanted: number): string {
    if (load.unnamed >= least && (named + load.unnamed) * 2 >= wanted) {
        return `a program with no name Spwn can say uses ${String(load.unnamed)} % of its processors`;
    }
    if ((load.missed ?? 0) * 2 >= Math.max(load.used, 1) && (load.begun ?? 0) >= many) {
        return 'many short programs use it, each ended before it could be named';
    }
    return 'Spwn could not tell which programs overload it';
}

// invariant: programs explain how busy a machine is when the ones named use at least half of what it is busy with, a
// load past its processors counted as all of them. The load counts work that waits, on a disk above all, which uses no
// processor: when more waits than works, none is named, and none is when what overloaded the machine seems over.
export function explaining(load: Load, busy: number): Explained {
    const wanted = Math.min(busy, 100);
    if (load.waits !== undefined && (load.used + load.waits) * 2 < wanted) {
        const why = 'what overloaded it seems to have ended: its processors are mostly free now';
        return { programs: [], why };
    }
    if (load.waits !== undefined && load.waits > load.used) {
        return { programs: [], why: 'more of its work waits, most often on a disk, than runs' };
    }
    const programs = load.programs.slice(0, most).filter((one) => one.share >= least);
    const named = programs.reduce((sum, one) => sum + one.share, 0);
    return named * 2 >= wanted
        ? { programs, why: '' }
        : { programs: [], why: unexplained(load, named, wanted) };
}
