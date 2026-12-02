import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../cli/spwn.bin.ts', import.meta.url));
const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
    homes.push(home);
    return home;
}

function told(
    home: string,
    args: readonly string[],
): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync([process.execPath, cli, ...args], { env: { HOME: home } });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

// value: the status the command line tells once an engine answers in this home, asked again for up to five seconds.
async function answered(home: string): Promise<{ exit: number; stderr: string; stdout: string }> {
    let said = told(home, ['status']);
    for (let tries = 0; tries < 100 && said.exit !== 0; tries += 1) {
        await Bun.sleep(50);
        said = told(home, ['status']);
    }
    return said;
}

function fields(line: string): readonly unknown[] {
    const read: unknown = JSON.parse(line);
    return ['open', 'pid', 'since', 'socket'].map((name): unknown =>
        typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined,
    );
}

describe('engine.bin', () => {
    test('with no home the engine has no place to answer on, says so with its repair, and ends', () => {
        // Given - the entry of the engine, run by the Bun that runs this test, with an empty environment
        const run = Bun.spawnSync([process.execPath, entry], { env: {}, stdin: 'ignore' });

        // Then - it is unplaced, said with its repair, and it exits as a failure, having written nothing on stdout
        expect([run.exitCode, run.stdout.toString(), run.stderr.toString()]).toStrictEqual([
            1,
            '',
            "the engine has no place to answer on: \n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n",
        ]);
    });

    test('a home whose folder on the way others may write refuses the start, said with its repair, and binds nothing', () => {
        // Given - a home whose `.local` its group may write
        const home = homed();
        mkdirSync(join(home, '.local'), { mode: 0o700 });
        chmodSync(join(home, '.local'), 0o770);
        const run = Bun.spawnSync([process.execPath, entry], {
            env: { HOME: home },
            stdin: 'ignore',
            timeout: 10_000,
        });
        const state = `${home}/.local/state/spwn-next`;

        // Then - it is refused as foreign, the folder named with its mode, and no folder of state was made
        expect([
            run.exitCode,
            run.stdout.toString(),
            run.stderr.toString(),
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([
            2,
            '',
            `a folder the engine works in is not spwn-next's own: ${state}: refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home}/.local may be written by others, mode 0770\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`,
            false,
        ]);
    });

    test('a call asked with Spwn closed says it is not open, and exits 3', () => {
        // Given - a home where no engine answers
        const said = told(homed(), ['status']);

        // Then - the Go's sentence, and its exit
        expect(said).toStrictEqual({
            exit: 3,
            stderr: 'Spwn is not open. Open it: spwn-next open\n',
            stdout: '',
        });
    });

    test('a call asked of the engine is answered through its socket, and the engine ends when its stdin closes', async () => {
        // Given - the engine's entry started in a home, its stdin held, then the status asked by the command line
        const home = homed();
        const opened = Bun.spawn([process.execPath, entry], {
            env: { HOME: home },
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'ignore',
        });
        const said = await answered(home);
        await opened.stdin.end();
        const ended = await opened.exited;
        const [open, pid, since, socket] = fields(said.stdout);

        // Then - the status of the engine that answered, since a moment written to the second in UTC, and an engine that ended well
        expect([said.exit, said.stderr, ended, open, pid, socket]).toStrictEqual([
            0,
            '',
            0,
            true,
            opened.pid,
            `${home}/.local/state/spwn-next/engine.sock`,
        ]);
        expect(since).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u);
    });

    test('two engines started at once in one home: one answers, the other is refused as held and ends', async () => {
        // Given - two engines' entries started together in one fresh home, their stdins held
        const home = homed();
        const engines = [0, 1].map(() =>
            Bun.spawn([process.execPath, entry], {
                env: { HOME: home },
                stderr: 'pipe',
                stdin: 'pipe',
                stdout: 'ignore',
            }),
        );
        const [first, second] = engines;
        if (first === undefined || second === undefined) {
            throw new Error('two engines were started');
        }
        const ended = await Promise.race([
            first.exited.then(() => first),
            second.exited.then(() => second),
        ]);
        const left = ended === first ? second : first;
        const said = await answered(home);
        await left.stdin.end();
        const exits = [await ended.exited, await left.exited];
        const refusal = await new Response(ended.stderr).text();
        const [open, pid] = fields(said.stdout);

        // Then - the first to end was refused as held, the other answered with its own pid and ended well
        expect([exits, refusal.split('\n')[0], said.exit, open, pid]).toStrictEqual([
            [2, 0],
            `another engine answers on this socket: ${home}/.local/state/spwn-next/engine.sock`,
            0,
            true,
            left.pid,
        ]);
    });
});
