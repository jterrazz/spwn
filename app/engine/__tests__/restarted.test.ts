import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { answered, endedWithin, startedIn, stateOf, told } from './__setup__/entry.ts';
import { asked } from './__setup__/ground.ts';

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

// value: the pid and the moment of opening of the status the engine answered.
function opening(line: string): readonly unknown[] {
    const read: unknown = JSON.parse(line);
    return ['pid', 'since'].map((name): unknown =>
        typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined,
    );
}

describe('restarted', () => {
    test('a restart composes the engine anew: the run after it opened at its own moment, in the same process', async () => {
        // Given - the engine's entry started in a home, its status read, then a second later a restart asked
        const home = homed();
        const opened = startedIn(home, home);
        const first = await answered(home);
        const before = opening(first.stdout);
        await Bun.sleep(1100);
        const restarted = await asked(
            join(stateOf(home), 'engine.sock'),
            JSON.stringify({ call: 'engine.restart', confirmed: false, input: {} }),
        );

        // When - the status is asked again until the run after the restart answers it
        let after = before;
        for (let tries = 0; tries < 100 && after[1] === before[1]; tries += 1) {
            await Bun.sleep(50);
            const said = told(home, ['status']);
            after = said.exit === 0 ? opening(said.stdout) : before;
        }
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - the same pid answered both, the second run at a moment of its own, and the engine ended well
        expect([
            restarted.includes(`"pid":${String(opened.pid)}`),
            before[0],
            after[0],
            after[1] !== before[1],
            ended,
        ]).toStrictEqual([true, opened.pid, opened.pid, true, 0]);
    }, 20_000);
});
