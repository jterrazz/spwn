import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../spwn.bin.ts', import.meta.url));
const engine = fileURLToPath(new URL('../../engine/engine.bin.ts', import.meta.url));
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

function told(home: string, args: readonly string[]): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync([process.execPath, cli, ...args], { env: { HOME: home } });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

describe('spwn.bin', () => {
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
        const opened = Bun.spawn([process.execPath, engine], {
            env: { HOME: home },
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'ignore',
        });
        let said = told(home, ['status']);
        for (let tries = 0; tries < 100 && said.exit !== 0; tries += 1) {
            await Bun.sleep(50);
            said = told(home, ['status']);
        }
        await opened.stdin.end();
        const ended = await opened.exited;
        const document: unknown = JSON.parse(said.stdout);

        // Then - the status of the engine that answered, and an engine that ended well
        expect([said.exit, said.stderr, ended]).toStrictEqual([0, '', 0]);
        expect(document).toStrictEqual({
            open: true,
            pid: opened.pid,
            since: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u),
            socket: `${home}/.local/state/spwn-next/engine.sock`,
        });
    });
});
