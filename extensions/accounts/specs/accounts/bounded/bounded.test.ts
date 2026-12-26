import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { bounded, ended, starting } from '../../../contract/bounded.ts';

// value: a `setsid` that leads a group of its own, as a machine's does, and one that is named and refuses to run.
const programs = {
    leads: join(import.meta.dir, '__fixtures__/leads'),
    refuses: join(import.meta.dir, '__fixtures__/refuses'),
};

type Way = { readonly setsid: keyof typeof programs; readonly shell: string };

// value: a bound as a shell of a machine runs it, beside one of those `setsid`.
function held({ setsid, shell }: Way, seconds: number, command: readonly string[]) {
    const [, flag = '', script = '', ...words] = bounded(seconds, command);
    const env = { ...process.env, PATH: `${programs[setsid]}:${process.env.PATH ?? ''}` };
    return { env, flag, script, shell, words };
}

// value: what a machine's own shell answers of a program held to so many seconds.
function ran(way: Way, seconds: number, ...command: readonly string[]): readonly unknown[] {
    const { env, flag, script, shell, words } = held(way, seconds, command);
    const { status, stderr, stdout } = spawnSync(shell, [flag, script, ...words], {
        encoding: 'utf8',
        env,
    });
    return [status, stdout, stderr];
}

function started(way: Way, seconds: number, command: readonly string[]) {
    const { env, flag, script, shell, words } = held(way, seconds, command);
    return spawn(shell, [flag, script, ...words], { env, stdio: ['ignore', 'pipe', 'ignore'] });
}

function lives(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: whether a process is gone before so many milliseconds are over.
async function gone(pid: number, within: number): Promise<boolean> {
    const end = Date.now() + within;
    while (lives(pid) && Date.now() < end) {
        await Bun.sleep(20);
    }
    return !lives(pid);
}

const deaf = "trap '' HUP INT TERM;";

// value: a program that says its own process, then waits a minute; held to so many seconds.
function waiting(way: Way, seconds: number, first = '') {
    return started(way, seconds, ['sh', '-c', `${first} echo $$; exec sleep 60`]);
}

async function pidOf(starter: ReturnType<typeof waiting>): Promise<number> {
    const said: readonly unknown[] = await once(starter.stdout, 'data');
    return Number(String(said[0]));
}

// value: a program that ends at a word and has a child deaf to it, and the process of that child; held to so many
// seconds.
async function parent(way: Way, seconds: number) {
    const child = `sh -c "${deaf} echo \\$\\$; sleep 60; :" & wait`;
    const starter = started(way, seconds, ['sh', '-c', child]);
    return { child: await pidOf(starter), starter };
}

let turn = 0;

// value: a starter kept half a second between what it just began and the name it gives it, as a loaded machine keeps
// value: one; it says so on its fourth stream. Its program and its timer sleep for seconds no other process counts.
function paused(way: Way, begun: string) {
    turn += 2;
    const seconds = 100_000 + process.pid * 10 + turn;
    const command = ['sleep', String(seconds + 1)];
    const { env, flag, script, shell, words } = held(way, seconds, command);
    expect(script.split(begun)).toHaveLength(2);
    const slow = script.replace(begun, () => `echo here >&3; sleep 0.5; ${begun}`);
    const stdio = ['ignore', 'ignore', 'ignore', 'pipe'] as const;
    const starter = spawn(shell, [flag, slow, ...words], { env, stdio: [...stdio] });
    const own = new RegExp(`^\\s*(\\d+) [^Z]\\S*\\s+sleep (?:${seconds}|${seconds + 1})$`, 'u');
    const left = (): readonly number[] =>
        spawnSync('ps', ['-axo', 'pid=,stat=,args='], { encoding: 'utf8' })
            .stdout.split('\n')
            .flatMap((row) => own.exec(row)?.[1] ?? [])
            .map(Number);
    const word = starter.stdio[3];
    if (!word) {
        throw new Error('the starter has no fourth stream');
    }
    return { begins: once(word, 'data'), left, starter };
}

// value: what is still left three seconds on, ended so that a red run leaves nothing either.
async function cleared(left: () => readonly number[]): Promise<readonly number[]> {
    const end = Date.now() + 3000;
    while (left().length > 0 && Date.now() < end) {
        await Bun.sleep(50);
    }
    const still = left();
    for (const pid of still) {
        process.kill(pid, 'SIGKILL');
    }
    return still;
}

const shells = ['sh', 'bash'] as const;

// value: every shell beside each `setsid`; where nothing leads a group and the shell makes none, a program is still
// value: held, alone.
const ways = shells.flatMap((shell) => [
    { setsid: 'leads', shell } as const,
    { setsid: 'refuses', shell } as const,
]);

// value: each case of a table, in each shell that has a group led.
function grouped<const T>(rows: readonly T[]) {
    return shells.flatMap((shell) =>
        rows.map((row) => ({ ...row, shell, way: { setsid: 'leads', shell } as const })),
    );
}

describe('bounded', () => {
    test.each(ways)(
        'a program that ends by itself says and exits what it does alone, its words whole, in $shell where setsid $setsid',
        (way) => {
            // Given - a program with both streams, an exit, and words a shell would read
            const program = [
                'sh',
                '-c',
                'printf "%s|" "$@"; echo no >&2; exit 7',
                'sh',
                'a b',
                "it's $x",
            ];

            // Then - nothing is changed, behind the start its machine is in, which the machine says again when asked
            const [shell = '', ...words] = starting;
            const start = spawnSync(shell, words, { encoding: 'utf8' }).stdout;
            expect(start).toMatch(/^start \S+\n$/u);
            expect(ran(way, 60, ...program)).toStrictEqual([7, "a b|it's $x|", `${start}no\n`]);
        },
    );

    test.each(ways)(
        'a program that waits is ended at its time, in $shell where setsid $setsid',
        async (way) => {
            // Given - a program held to one second
            const starter = waiting(way, 1);
            const pid = await pidOf(starter);

            // When - its time is over
            const exit: readonly unknown[] = await once(starter, 'exit');

            // Then - it is gone, and its starter says so
            expect([exit[0], lives(pid)]).toStrictEqual([ended, false]);
        },
    );

    test.each(ways)(
        'a program asked to stop is ended with its starter, in $shell where setsid $setsid',
        async (way) => {
            // Given - a program held to a minute
            const starter = waiting(way, 60);
            const pid = await pidOf(starter);

            // When - its starter is asked to stop
            starter.kill('SIGTERM');
            const exit: readonly unknown[] = await once(starter, 'exit');

            // Then - both are gone
            expect([exit[0], lives(pid)]).toStrictEqual([143, false]);
        },
    );

    test.each(ways)(
        'a program that refuses to stop is ended with its starter, in $shell where setsid $setsid',
        async (way) => {
            // Given - a program deaf to the usual signals, held to a minute
            const starter = waiting(way, 60, deaf);
            const pid = await pidOf(starter);

            // When - its starter is asked to stop
            starter.kill('SIGTERM');
            const exit: readonly unknown[] = await once(starter, 'exit');

            // Then - both are gone
            expect([exit[0], lives(pid)]).toStrictEqual([143, false]);
        },
    );

    test.each(
        grouped([
            { begun: 'p=$!', what: 'the program' },
            { begun: 'w=$!', what: 'its timer' },
        ]),
    )(
        'a starter asked to stop once $what began and before it is named leaves nothing behind, in $shell',
        async ({ begun, way }) => {
            // Given - a starter held in that instant, which says so
            const { begins, left, starter } = paused(way, begun);
            await begins;

            // When - it is asked to stop there
            starter.kill('SIGTERM');
            await once(starter, 'exit');

            // Then - neither the program nor its timer is left
            await expect(cleared(left)).resolves.toStrictEqual([]);
        },
    );

    test.each(
        grouped([
            { exits: ended, seconds: 1, signal: undefined, when: 'at its time' },
            {
                exits: 143,
                seconds: 60,
                signal: 'SIGTERM',
                when: 'when its starter is asked to stop',
            },
            { exits: null, seconds: 2, signal: 'SIGKILL', when: 'at its time, its starter killed' },
        ]),
    )(
        'a child deaf to the usual signals ends $when, in $shell',
        async ({ exits, seconds, signal, way }) => {
            // Given - a program whose child refuses to stop
            const { child, starter } = await parent(way, seconds);
            const exited = once(starter, 'exit');

            // When - it ends that way
            if (signal !== undefined) {
                starter.kill(signal);
            }
            const exit: readonly unknown[] = await exited;

            // Then - the child is gone too, long before its own end
            expect([exit[0], await gone(child, 10_000)]).toStrictEqual([exits, true]);
        },
    );
});
