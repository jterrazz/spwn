import { execFile } from 'node:child_process';

// value: seconds one command may last before it is described. The runner ends a whole story at 30, and with it every
// process there was to read; the slowest command of a story takes a few.
const LONG = 12;

// value: milliseconds between two looks at the computer's processes, and the most commands one run describes.
const EVERY = 2000;
const MOST = 3;

export type Row = {
    readonly age: number;
    readonly command: string;
    readonly parent: number;
    readonly pid: number;
    readonly state: string;
};

// value: the seconds of an age as `ps` writes one, `[[days-]hours:]minutes:seconds`.
function seconds(age: string): number {
    const [clock = '', days = '0'] = age.split('-').toReversed();
    return (
        clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) + Number(days) * 86_400
    );
}

export function rowsOf(table: string): readonly Row[] {
    return table
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => {
            const [pid, parent, state = '', age = '', ...words] = line.trim().split(/\s+/u);
            const command = words.join(' ');
            return { age: seconds(age), command, parent: Number(parent), pid: Number(pid), state };
        });
}

function under(rows: readonly Row[], top: Row): readonly Row[] {
    const below = rows.filter((row) => row.parent === top.pid && row.pid !== top.pid);
    return [top, ...below.flatMap((row) => under(rows, row))];
}

// value: each command run through `program` for `long` seconds or more, with every process under it, the command first.
export function stuckIn(
    rows: readonly Row[],
    program: string,
    long: number,
): readonly (readonly Row[])[] {
    const ours = rows.filter((row) => row.command.includes(program));
    const pids = new Set(ours.map((row) => row.pid));
    return ours
        .filter((row) => row.age >= long && !pids.has(row.parent))
        .map((row) => under(rows, row));
}

// invariant: what a tool of the computer says, or that it did not: a description never fails the run it describes.
// `lsof` ends red over a process that ended meanwhile, and what it said of the others counts.
async function said(program: string, args: readonly string[]): Promise<string> {
    return await new Promise((resolve) => {
        execFile(program, args, { maxBuffer: 4_194_304, timeout: 8000 }, (error, stdout) => {
            resolve(error === null || stdout !== '' ? stdout : `${program} did not answer\n`);
        });
    });
}

// value: of what `sample` says of a process, the call each of its threads waits in, then the head of its stacks.
function stacksOf(sampled: string): string {
    const [graph = '', rest = ''] = sampled.split('Sort by top of stack');
    const [tops = ''] = rest.split('Binary Images:');
    const stacks = graph.slice(Math.max(graph.indexOf('Call graph:'), 0)).split('\n');
    return `${tops.trim()}\n${stacks.slice(0, 40).join('\n')}`;
}

// value: what makes `sample` say what it saw, where it would leave a file of its own in `/tmp` too.
const SPOKEN = ['-mayDie', '-file', '/dev/stdout'];

// value: where each process of a Mac waits, by its stacks, and what each holds open but the programs it is made of.
async function waits(tree: readonly Row[]): Promise<string> {
    if (process.platform !== 'darwin') {
        return '';
    }
    const held = said('/usr/sbin/lsof', ['-nP', '-p', tree.map((row) => row.pid).join(',')]);
    const stacks = tree.map(async (row) => {
        const sampled = await said('/usr/bin/sample', [String(row.pid), '1', ...SPOKEN]);
        return `stacks of ${row.pid}\n${stacksOf(sampled)}\n`;
    });
    const listed = await held;
    const files = listed.split('\n').filter((line) => !/ txt +REG /u.test(line));
    return [files.join('\n'), ...(await Promise.all(stacks))].join('\n');
}

async function described(tree: readonly Row[]): Promise<string> {
    const lines = tree.map(
        (row) =>
            `${row.pid} under ${row.parent} ${row.state} ${row.age}s ${row.command.slice(0, 240)}`,
    );
    return `\na command of a story does not end\n${lines.join('\n')}\n${await waits(tree)}\n`;
}

type Watch = {
    readonly long?: number;
    readonly program: string;
    readonly say: (text: string) => void;
};

// invariant: a command of a story that does not end is described while it still runs, once, and never ended nor given
// longer: the runner alone judges it.
export function looking({ long = LONG, program, say }: Watch): () => Promise<void> {
    const known = new Set<number>();
    return async () => {
        const table = await said('ps', ['-axww', '-o', 'pid=,ppid=,stat=,etime=,command=']);
        const fresh = stuckIn(rowsOf(table), program, long)
            .filter(([top]) => top !== undefined && !known.has(top.pid))
            .slice(0, MOST - known.size);
        for (const [top] of fresh) {
            known.add(top?.pid ?? 0);
        }
        for (const text of await Promise.all(fresh.map(described))) {
            say(text);
        }
    };
}

// invariant: the look goes on beside the stories, and is over when the function given is called.
export function watched(watch: Watch): () => void {
    const look = looking(watch);
    const every = setInterval(() => {
        void (async (): Promise<void> => {
            await look();
        })();
    }, EVERY);
    every.unref();
    return () => {
        clearInterval(every);
    };
}
