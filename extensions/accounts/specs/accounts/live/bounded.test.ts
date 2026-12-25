import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';

import { bounded, ended } from '../../../contract/bounded.ts';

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

// value: a program that says its own process, then waits a minute; held to so many seconds.
function waiting(seconds: number) {
    const [shell = '', ...words] = bounded(seconds, ['sh', '-c', 'echo $$; exec sleep 60']);
    return spawn(shell, words, { stdio: ['ignore', 'pipe', 'inherit'] });
}

async function pidOf(starter: ReturnType<typeof waiting>): Promise<number> {
    const said: readonly unknown[] = await once(starter.stdout, 'data');
    return Number(String(said[0]));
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

        // Then - nothing is changed
        expect(ran(60, ...program)).toStrictEqual([7, "a b|it's $x|", 'no\n']);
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
        await Bun.sleep(50);

        // Then - both are gone
        expect([exit[0], lives(pid)]).toStrictEqual([143, false]);
    });

    test('a program whose starter was killed ends at its time all the same', async () => {
        // Given - a program held to one second, whose starter is killed
        const starter = waiting(1);
        const pid = await pidOf(starter);
        starter.kill('SIGKILL');
        await once(starter, 'exit');
        const left = lives(pid);

        // When - its time is over
        await Bun.sleep(1500);

        // Then - it went on, then was gone
        expect([left, lives(pid)]).toStrictEqual([true, false]);
    });
});
