import { fields, integer } from './words.ts';

// value: one program at work, all its processes together: the name a person knows, the share of every processor of the
// machine they use, in whole percent, and how many they are.
export type Program = { readonly name: string; readonly processes: number; readonly share: number };

// value: what the processors of a machine do: the share of them in use, by anything, and the programs that use them,
// the heaviest first.
export type Load = { readonly programs: readonly Program[]; readonly used: number };

// value: one process at work: its share, in percent of every processor, and the name of its program, empty when the
// machine says none that is safe to say.
type Process = { readonly name: string; readonly share: number };

const refused = 'the machine did not say its programs';

function whole(share: number): number {
    return Math.min(100, Math.round(share));
}

function gathered(processes: readonly Process[], used: number): Load {
    const held = new Map<string, { processes: number; share: number }>();
    for (const { name, share } of processes) {
        const before = held.get(name) ?? { processes: 0, share: 0 };
        held.set(name, { processes: before.processes + 1, share: before.share + share });
    }
    held.delete('');
    const programs = [...held]
        .toSorted(([, a], [, b]) => b.share - a.share)
        .map(([name, one]) => ({ name, processes: one.processes, share: whole(one.share) }));
    return { programs, used: whole(used) };
}

// value: the service of macOS each virtual machine of a Mac runs in, whichever app started it, by a name a person knows.
const known = new Map([['com.apple.Virtualization.VirtualMachine', 'Virtual machine']]);

// invariant: a process of a Mac is named by the app that holds it, else by its executable. The path it says is its own
// to write, and may hold what it was started with: it is believed only when it ends in the name the kernel holds,
// which is cut at 16 bytes; else the kernel's name alone is said.
export function macName(kernel: string, path: string): string {
    const last = path.split('/').at(-1) ?? '';
    if (!path.startsWith('/') || kernel === '' || !last.startsWith(kernel)) {
        return kernel;
    }
    return /\/(?<app>[^/]+)\.app\//u.exec(path)?.groups?.app ?? known.get(last) ?? last;
}

// invariant: the programs of a Mac are read from two lists of `ps`: each process, its share of one processor over the
// last minute and the name the kernel holds; then each process and the path it says.
export function macPrograms(shares: string, paths: string, cores: number): Load {
    const said = new Map(
        paths.split('\n').map((line) => {
            const { path = '', pid = '' } =
                /^\s*(?<pid>\d+)\s+(?<path>.*?)\s*$/u.exec(line)?.groups ?? {};
            return [pid, path] as const;
        }),
    );
    const processes = shares.split('\n').flatMap((line): Process[] => {
        const { kernel, pid, share } =
            /^\s*(?<pid>\d+)\s+(?<share>\d+[.,]\d+)\s+(?<kernel>.*?)\s*$/u.exec(line)?.groups ?? {};
        return pid === undefined || share === undefined || kernel === undefined
            ? []
            : [
                  {
                      name: macName(kernel, said.get(pid) ?? ''),
                      share: Number(share.replace(',', '.')) / cores,
                  },
              ];
    });
    if (processes.length === 0) {
        throw new Error(refused);
    }
    return gathered(
        processes,
        processes.reduce((sum, one) => sum + one.share, 0),
    );
}

// value: the line that parts what the Linux script prints: two readings of the processes, then their executables.
const parting = '--';

// value: what reads the processes of a Linux machine: what the kernel counts of its processors and of each process,
// twice, a second apart, then the executable of each it lets the user see. A process that ends meanwhile is no failure.
export const linuxReading = [
    'for turn in 1 2; do',
    'head -n 1 /proc/stat || exit 1',
    String.raw`cat /proc/[0-9]*/stat 2>/dev/null | sed -E 's/^([0-9]+ \(.*\) ([^ ]+ ){20}).*/\1/'`,
    `echo ${parting}`,
    '[ "$turn" = 2 ] || sleep 1',
    'done',
    'ls -l /proc/[0-9]*/exe 2>/dev/null',
    'exit 0',
].join('\n');

type Counted = {
    readonly all: number;
    readonly idle: number;
    readonly of: ReadonlyMap<string, { readonly comm: string; readonly ticks: number }>;
};

// invariant: a process is told by its number and when it started, so a number given again is another process.
function counted(said: string): Counted {
    const [first = '', ...lines] = said.trim().split('\n');
    const processors = fields(first).slice(1, 9).map(integer);
    if (!first.startsWith('cpu ') || processors.length < 8 || processors.includes(undefined)) {
        throw new Error(refused);
    }
    const ticks = processors.map((one) => one ?? 0);
    const of = new Map(
        lines.flatMap((line) => {
            const {
                comm = '',
                pid,
                rest = '',
            } = /^(?<pid>\d+) \((?<comm>.*)\) (?<rest>.*)$/u.exec(line)?.groups ?? {};
            const at = fields(rest);
            const [user, system] = [integer(at[11] ?? ''), integer(at[12] ?? '')];
            return pid === undefined || user === undefined || system === undefined
                ? []
                : [[`${pid} ${at[19] ?? ''}`, { comm, ticks: user + system }] as const];
        }),
    );
    return {
        all: ticks.reduce((sum, one) => sum + one, 0),
        idle: (ticks[3] ?? 0) + (ticks[4] ?? 0),
        of,
    };
}

// invariant: a process of Linux is named by its executable, else by the first word of the name the kernel holds, which
// a process can write, and some write what they were started with.
export function linuxName(comm: string, executable: string): string {
    const last =
        executable
            .replace(/ \(deleted\)$/u, '')
            .split('/')
            .at(-1) ?? '';
    return last === '' ? (/[\w.+-]+/u.exec(comm)?.[0] ?? '') : last;
}

// invariant: the programs of a Linux machine are read from what the kernel counted between the two readings.
export function linuxPrograms(said: string): Load {
    const [first = '', second = '', links = ''] = said.split(`\n${parting}\n`);
    const before = counted(first);
    const after = counted(second);
    const passed = after.all - before.all;
    if (passed < 1) {
        throw new Error(refused);
    }
    const executables = new Map(
        [...links.matchAll(/ \/proc\/(?<pid>\d+)\/exe -> (?<to>.*)$/gmu)].map(({ groups }) => [
            groups?.pid ?? '',
            groups?.to ?? '',
        ]),
    );
    const processes = [...after.of].map(([key, one]): Process => {
        const ticks = Math.max(0, one.ticks - (before.of.get(key)?.ticks ?? 0));
        const name = linuxName(one.comm, executables.get(key.split(' ')[0] ?? '') ?? '');
        return { name, share: (ticks * 100) / passed };
    });
    return gathered(processes, ((passed - (after.idle - before.idle)) * 100) / passed);
}

// value: how many programs are named at most, and the least share of the processors that is worth a name, in percent.
const most = 3;
const least = 5;

// invariant: programs explain how busy a machine is when the ones named use at least half of what it is busy with, a
// load past its processors counted as all of them. The load counts work that waits, on a disk above all, which uses no
// processor: then no program explains it, and none is named.
export function explaining(load: Load, busy: number): readonly Program[] {
    const named = load.programs.slice(0, most).filter((one) => one.share >= least);
    const share = named.reduce((sum, one) => sum + one.share, 0);
    return share * 2 >= Math.min(busy, 100) ? named : [];
}
