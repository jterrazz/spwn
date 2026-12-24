import { Database } from 'bun:sqlite';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { placed, soon, started, told, unmade } from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

// value: a memory of another shape than this build's, as a later release leaves it.
function later(file: string): void {
    const db = new Database(file);
    db.run('CREATE TABLE row (store TEXT, key TEXT, document BLOB)');
    db.run('PRAGMA user_version = 7');
    db.close();
}

// value: what the reading of a memory SQLite refuses says, by the cause SQLite names.
function shut(cause: string): string {
    return [
        `the memory could not be opened, so the engine does not start: memory.db: ${cause}`,
        '  repair: quit Spwn. If the cause above is a file that is malformed or no database, make a folder of your own and move into it ~/.local/state/spwn-next/memory.db, with memory.db-wal and memory.db-shm when they stand beside it: nothing is deleted, and Spwn then starts with nothing remembered. If the file is unable to be opened, run `chmod 600 ~/.local/state/spwn-next/memory.db`. For any other cause, put right what it names. Then open Spwn again',
        '',
    ].join('\n');
}

// value: the ways a whole memory is damaged: what each leaves at its place, and how the reading of it refuses.
const damages: Readonly<
    Record<
        string,
        {
            readonly exit: number;
            readonly leaves: (file: string) => void;
            readonly mode?: number;
            readonly stderr: string;
        }
    >
> = {
    'of a later release': {
        exit: 2,
        leaves: later,
        stderr: [
            'the memory holds a shape this build does not bring forward, of a later release, a build of development or another program, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 1101045583',
            '  repair: open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again',
            '',
        ].join('\n'),
    },
    'that is no database': {
        exit: 1,
        leaves: (file) => {
            writeFileSync(file, 'no database at all, only words '.repeat(40));
        },
        stderr: shut('file is not a database'),
    },
    truncated: {
        exit: 1,
        leaves: (file) => {
            later(file);
            writeFileSync(file, readFileSync(file).subarray(0, 1000));
        },
        stderr: shut('database disk image is malformed'),
    },
    'that its owner cannot read': {
        exit: 1,
        leaves: later,
        mode: 0o000,
        stderr: shut('unable to open database file'),
    },
};

describe('doctor', () => {
    // invariant: a memory that cannot be opened is never said to be sound: with Spwn closed doctor says its records are
    // not checked and how to have them checked, and leaves the file as it is; the reading of it says what to do.
    test.each(Object.entries(damages))(
        'with Spwn closed, doctor says the records of a memory %s are not checked, and leaves it as it is',
        (_, { exit, leaves, mode = 0o600, stderr }) => {
            // Given - the engine's folder of state, holding its lock and a damaged memory
            const place = placed();
            mkdirSync(place.state, { mode: 0o700, recursive: true });
            writeFileSync(place.lock, '', { mode: 0o600 });
            const file = join(place.state, 'memory.db');
            leaves(file);
            const before = readFileSync(file);
            chmodSync(file, mode);

            // When - doctor is asked, then the memory is read
            const said = told(place.home, ['doctor']);
            const read = told(place.home, ['memory', 'dump']);

            // Then - doctor says what it did not check, the reading refuses with a repair, and the file is untouched
            expect(said).toStrictEqual({
                exit: 0,
                stderr: '',
                stdout: [
                    'findings',
                    'open\tSpwn Next is not open, so the records of its memory, the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked\topen Spwn Next, then run doctor again',
                    '',
                ].join('\n'),
            });
            expect(read).toStrictEqual({ exit, stderr, stdout: '' });
            chmodSync(file, 0o600);
            expect(readFileSync(file).equals(before)).toBe(true);
        },
        60_000,
    );

    // invariant: doctor names each leftover of Spwn's own with its repair, and touches none: a socket left at the
    // engine's place that answers nobody is said before the checks that wait for Spwn open, the PATH it was not sent
    // judged not at all, and the home keeps every path as it was, the
    // folder its door is loaded from included (plan amendment 123 (a)).
    test('testDoctorNamesALeftoverSocket: with Spwn closed, doctor says the socket that answers nobody and Spwn not open, and changes nothing', async () => {
        // Given - the engine's folder of state, closed to others, holding a socket whose listener was killed
        const place = placed();
        mkdirSync(place.state, { mode: 0o700, recursive: true });
        const listener = started(place.home, [
            process.execPath,
            '-e',
            `Bun.listen({ socket: { data: () => undefined }, unix: ${JSON.stringify(place.socket)} }); setInterval(() => undefined, 1000);`,
        ]);
        const bound = await soon(() => existsSync(place.socket));
        listener.kill('SIGKILL');
        await listener.exited;
        const before = inventory(place.home);

        // When - doctor is asked with Spwn closed
        const said = told(place.home, ['doctor']);

        // Then - the two findings in their order, each with its repair, and nothing of the home moved
        expect([bound, said, moved(before, inventory(place.home), () => false)]).toStrictEqual([
            true,
            {
                exit: 0,
                stderr: '',
                stdout: [
                    'findings',
                    `socket\ta socket is left at the place of the engine, and no engine answers on it: ${place.socket}\topen Spwn Next: its engine removes a socket that answers nobody before it binds its own`,
                    'open\tSpwn Next is not open, so the records of its memory, the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked\topen Spwn Next, then run doctor again',
                    '',
                ].join('\n'),
            },
            [],
        ]);
    }, 60_000);
});
