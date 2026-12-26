import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';

import { bounded, ended, starting } from '../../../contract/bounded.ts';

// value: what a machine's own shell answers of a program held to so many seconds.
function ran(seconds: number, ...command: readonly string[]): readonly unknown[] {
    const [shell = '', ...words] = bounded(seconds, command);
    const { status, stderr, stdout } = spawnSync(shell, words, { encoding: 'utf8' });
    return [status, stdout, stderr];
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
function waiting(seconds: number, first = '') {
    const program = ['sh', '-c', `${first} echo $$; exec sleep 60`];
    const [shell = '', ...words] = bounded(seconds, program);
    return spawn(shell, words, { stdio: ['ignore', 'pipe', 'ignore'] });
}

async function pidOf(starter: ReturnType<typeof waiting>): Promise<number> {
    const said: readonly unknown[] = await once(starter.stdout, 'data');
    return Number(String(said[0]));
}

// value: a program that ends at a word and has a child deaf to it, and the process of that child; held to so many
// seconds.
async function parent(seconds: number) {
    const child = `sh -c "${deaf} echo \\$\\$; sleep 60; :" & wait`;
    const [shell = '', ...words] = bounded(seconds, ['sh', '-c', child]);
    const starter = spawn(shell, words, { stdio: ['ignore', 'pipe', 'ignore'] });
    return { child: await pidOf(starter), starter };
}

let turn = 0;

// value: a starter kept half a second between what it just began and the name it gives it, as a loaded machine keeps
// value: one; it says so on its fourth stream. Its program and its timer sleep for seconds no other process counts.
function held(begun: string) {
    turn += 2;
    const seconds = 100_000 + process.pid * 10 + turn;
    const [shell = '', flag = '', script = '', ...words] = bounded(seconds, [
        'sleep',
        String(seconds + 1),
    ]);
    expect(script.split(begun)).toHaveLength(2);
    const slow = script.replace(begun, () => `echo here >&3; sleep 0.5; ${begun}`);
    const stdio = ['ignore', 'ignore', 'ignore', 'pipe'] as const;
    const starter = spawn(shell, [flag, slow, ...words], { stdio: [...stdio] });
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

describe('bounded', () => {
    test('a program that ends by itself says and exits what it does alone, its words whole', () => {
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
        expect(start).toMatch(/^\S+\n$/u);
        expect(ran(60, ...program)).toStrictEqual([7, "a b|it's $x|", `${start}no\n`]);
    });

    test('a program that waits is ended at its time', async () => {
        // Given - a program held to one second
        const starter = waiting(1);
        const pid = await pidOf(starter);

        // When - its time is over
        const exit: readonly unknown[] = await once(starter, 'exit');

        // Then - it is gone, and its starter says so
        expect([exit[0], lives(pid)]).toStrictEqual([ended, false]);
    });

    test('a program asked to stop is ended with its starter', async () => {
        // Given - a program held to a minute
        const starter = waiting(60);
        const pid = await pidOf(starter);

        // When - its starter is asked to stop
        starter.kill('SIGTERM');
        const exit: readonly unknown[] = await once(starter, 'exit');

        // Then - both are gone
        expect([exit[0], lives(pid)]).toStrictEqual([143, false]);
    });

    test('a program that refuses to stop is ended with its starter', async () => {
        // Given - a program deaf to the usual signals, held to a minute
        const starter = waiting(60, deaf);
        const pid = await pidOf(starter);

        // When - its starter is asked to stop
        starter.kill('SIGTERM');
        const exit: readonly unknown[] = await once(starter, 'exit');

        // Then - both are gone
        expect([exit[0], lives(pid)]).toStrictEqual([143, false]);
    });

    test.each([
        ['the program', 'p=$!'],
        ['its timer', 'w=$!'],
    ])(
        'a starter asked to stop once %s began and before it is named leaves nothing behind',
        async (_, begun) => {
            // Given - a starter held in that instant, which says so
            const { begins, left, starter } = held(begun);
            await begins;

            // When - it is asked to stop there
            starter.kill('SIGTERM');
            await once(starter, 'exit');

            // Then - neither the program nor its timer is left
            await expect(cleared(left)).resolves.toStrictEqual([]);
        },
    );

    test.each([
        ['at its time', 1, undefined, ended],
        ['when its starter is asked to stop', 60, 'SIGTERM', 143],
        ['once its starter was killed', 60, 'SIGKILL', null],
    ] as const)('a child deaf to the usual signals ends %s', async (_, seconds, signal, exits) => {
        // Given - a program whose child refuses to stop
        const { child, starter } = await parent(seconds);
        const exited = once(starter, 'exit');

        // When - it ends that way
        if (signal !== undefined) {
            starter.kill(signal);
        }
        const exit: readonly unknown[] = await exited;

        // Then - the child is gone too, long before its own end
        expect([exit[0], await gone(child, 10_000)]).toStrictEqual([exits, true]);
    });
});
