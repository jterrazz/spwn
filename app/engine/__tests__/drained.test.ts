import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';

import { answered, endedWithin, startedIn, stateOf } from './__setup__/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// value: how many names the preferences file of the proof holds: enough that the answer naming each one passes what
// the system holds for a reader that does not read, on Linux and on macOS alike.
const names = 20_000;

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
    homes.push(home);
    return home;
}

// invariant: the engine as engine.bin.ts runs it hands every answer it closed whole to the system before its process
// ends: an answer still waiting for its reader as the engine's stream ends is written once the reader reads.
describe('drained', () => {
    test('an answer still waiting for a reader that reads nothing as the engine ends is handed whole once it reads', async () => {
        // Given - a home whose preferences file names many keys Spwn does not read, and the engine's entry started in it
        const home = homed();
        const folder = join(home, '.config', 'spwn-next');
        mkdirSync(folder, { mode: 0o700, recursive: true });
        const lines = Array.from({ length: names }, (_one, at) => `k${String(at)}: 1\n`);
        writeFileSync(join(folder, 'preferences.yaml'), lines.join(''), { mode: 0o600 });
        const opened = startedIn(home, home);
        await answered(home);

        // When - a client that reads nothing asks the preferences, the engine's stream ends, then the client reads
        const client = createConnection({ path: join(stateOf(home), 'engine.sock') });
        client.pause();
        const chunks: Uint8Array[] = [];
        const closed = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            chunks.push(chunk);
        });
        client.on('close', () => {
            closed.resolve(undefined);
        });
        client.write('{"call":"preferences.show","input":{}}\n');
        await Bun.sleep(2000);
        await opened.stdin.end();
        await Bun.sleep(500);
        client.resume();
        await closed.promise;
        const ended = await endedWithin(opened);
        const said = Buffer.concat(chunks).toString('utf8');
        const read: unknown = said.endsWith('}\n') ? JSON.parse(said) : undefined;
        const answer: unknown =
            typeof read === 'object' && read !== null ? Reflect.get(read, 'answer') : undefined;
        const unread: unknown =
            typeof answer === 'object' && answer !== null
                ? Reflect.get(answer, 'unread')
                : undefined;

        // Then - the whole answer, every name said, past what the system held, and an engine ended well
        expect([
            said.length > 1_000_000,
            Array.isArray(unread) ? unread.length : said.length,
            ended,
        ]).toStrictEqual([true, names, 0]);
    }, 30_000);
});
