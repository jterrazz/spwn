import { compose } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { Database } from 'bun:sqlite';
import { existsSync, lstatSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { alone, unheld } from '../alone.ts';
import { declaredCore } from '../declared.ts';
import { held as engineHeld } from '../modes.ts';
import { cleared, heldAt, short } from './support/ground.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the calls the command line answers alone over a home of the proof's own.
async function aloneIn(home: string): ReturnType<typeof alone> {
    return await alone({ cwd: home, executable: '/nowhere/spwn-next', home, kernel, mac: false });
}

// value: what the calls the command line answers alone answered to words, over a home of the proof's own.
async function answered(home: string, words: readonly string[]): Promise<readonly unknown[]> {
    const program = new Program({ calls: await aloneIn(home), excepted: {}, name: 'spwn-next' });
    const answers: unknown[] = [];
    await program.answer(background(), words, (one) => {
        answers.push(one.document);
    });
    return answers;
}

async function bundledRepair(): Promise<void> {
    // Given - a running Spwn Next bundle missing from PATH
    const path = '/Users/o/Applications/Spwn Next.app/Contents/Resources/bin/spwn';
    const process = { answers: () => false, bundled: () => path };
    const { calls } = compose({ process, started: { pid: 0, since: '', socket: '' } });
    const program = new Program({ calls, name: 'spwn-next' });

    // When - ask for a repair with no command on the search path
    const [exit, report] = await program.told(background(), [
        'engine',
        'doctor',
        '--path',
        '/nowhere',
    ]);

    // Then - the doctor offers a working link to the binary inside that bundle
    expect(exit).toBe(0);
    expect(report).toContain(
        "link spwn-next into a folder on PATH with `ln -s '/Users/o/Applications/Spwn Next.app/Contents/Resources/bin/spwn' ~/.local/bin/spwn-next`, then run doctor again",
    );
}

// value: what the closed dump of a home said: its answers, or the code it was refused by.
async function dumpedIn(home: string, ...words: readonly string[]): Promise<unknown> {
    return await answered(home, ['memory', 'dump', ...words])
        .then(([one]) => one)
        .catch((error: unknown) => (error instanceof FailureError ? error.mode.code : error));
}

describe('alone', () => {
    test.each([true, false])('closed CLI uninstall with existing state %s', async (started) => {
        // Given - the installer layout, before or after a first launch
        const home = short();
        const app = join(home, 'Applications', 'Spwn Next.app');
        const cli = join(app, 'Contents/Resources/bin/spwn');
        const link = join(home, '.local/bin/spwn-next');
        const state = join(home, '.local/state/spwn-next');
        mkdirSync(dirname(cli), { mode: 0o700, recursive: true });
        mkdirSync(dirname(link), { mode: 0o700, recursive: true });
        writeFileSync(cli, 'command');
        symlinkSync(cli, link);
        if (started) {
            mkdirSync(state, { mode: 0o700, recursive: true });
        }
        const calls = await alone({
            applications: join(home, 'Shared'),
            cwd: home,
            executable: link,
            home,
            kernel,
            mac: true,
            signatures: { identifier: async () => await Promise.resolve('sh.spwn.next') },
        });
        const program = new Program({ calls, name: 'spwn-next' });
        const words = ['engine', 'uninstall'];

        // When - the owner reads the plan, then confirms
        const [planned, plan] = await program.told(background(), [...words, '--plan']);
        const before = [existsSync(link), existsSync(state)];
        const [exit, said] = await program.told(background(), [...words, '--confirm', 'uninstall']);

        // Then - both paths were named before removal and neither is left behind
        expect([planned, before, exit]).toStrictEqual([0, [true, started], 0]);
        const targets: unknown = expect.arrayContaining([link, app]);
        const preview: unknown = JSON.parse(plan);
        const result: unknown = JSON.parse(said);
        expect(preview).toMatchObject({ writes: targets });
        expect(result).toMatchObject({ removed: targets });
        expect(lstatSync(link, { throwIfNoEntry: false })).toBeUndefined();
        expect(lstatSync(app, { throwIfNoEntry: false })).toBeUndefined();
    });

    test.each(['Other.app', 'Spwn.app'])(
        'a CLI inside %s never offers that bundle for removal',
        async (bundle) => {
            // Given - another app, or the app of the other channel, has a command with the same name
            const home = short();
            const other = join(home, 'Applications', bundle);
            const executable = join(other, 'Contents/Resources/bin/spwn');
            mkdirSync(dirname(executable), { mode: 0o700, recursive: true });
            writeFileSync(executable, 'other');
            mkdirSync(join(home, '.local/state/spwn-next'), { mode: 0o700, recursive: true });

            // When - the CLI prepares its uninstall plan
            const calls = await alone({
                applications: join(home, 'Shared'),
                cwd: home,
                executable,
                home,
                kernel,
                mac: true,
            });
            const program = new Program({ calls, name: 'spwn-next' });
            const [exit, plan] = await program.told(background(), [
                'engine',
                'uninstall',
                '--plan',
            ]);

            // Then - no bundle or command link is a target
            expect(exit).toBe(0);
            expect(plan).not.toContain(other);
            expect(plan).not.toContain('.local/bin/spwn-next');
        },
    );

    test('the doctor links the command from the running copy of the app', bundledRepair);

    test(
        'the command line answers alone the doctor, the log, the memory, the status and the uninstall, and nothing else',
        standaloneCalls,
    );

    // invariant: with no engine the status answers that Spwn is not open, as its document, never as a refusal.
    test(
        'a status with no engine answers it is not open, and the socket it would answer on',
        closedStatus,
    );

    test('a log read with no engine and no folder of state answers no line and makes nothing', async () => {
        // Given - a home with no folder of the program's state
        const home = short();

        // When - the log is read
        const answers = await answered(home, ['engine', 'logs']);

        // Then - no line is answered, and nothing is made in the home
        expect([answers, readdirSync(home)]).toStrictEqual([[{ lines: [] }], []]);
    });

    test('a log read with no engine reads the lines the engine wrote in its own folder', async () => {
        // Given - a folder of state the engine made, holding its log
        const home = short();
        const logs = join(home, '.local', 'state', 'spwn-next', 'logs');
        mkdirSync(logs, { mode: 0o700, recursive: true });
        const line = '2026-12-04T10:00:00Z\tengine\topened, pid 7\n';
        writeFileSync(join(logs, 'engine.log'), line, { mode: 0o600 });

        // When - the log is read
        const answers = await answered(home, ['engine', 'logs']);

        // Then - its line is answered
        expect(JSON.stringify(answers)).toContain('opened, pid 7');
    });

    test('a follow with no engine and no folder of state keeps following, makes nothing, and answers the lines once the folder stands', async () => {
        // Given - a home with no folder of the program's state, its log followed
        const home = short();
        const program = new Program({
            calls: await aloneIn(home),
            excepted: {},
            name: 'spwn-next',
        });
        const answers: unknown[] = [];
        const [context, cancel] = withCancel(background());
        let ended = false;
        const follow = async (): Promise<void> => {
            await program.answer(context, ['engine', 'logs', '--follow'], (one) => {
                answers.push(one.document);
            });
            ended = true;
        };
        const following = follow();
        await Bun.sleep(600);
        const before = [ended, readdirSync(home)];

        // When - the engine's folder of state stands, holding a line, then the follow is interrupted
        const logs = join(home, '.local', 'state', 'spwn-next', 'logs');
        mkdirSync(logs, { mode: 0o700, recursive: true });
        writeFileSync(join(logs, 'engine.log'), '2026-12-04T10:00:00Z\tengine\topened, pid 8\n', {
            mode: 0o600,
        });
        for (let tries = 0; tries < 20 && answers.length < 2; tries += 1) {
            await Bun.sleep(100);
        }
        cancel();
        await following;

        // Then - the follow waited, made nothing, then answered the line written
        expect([before, answers[0], JSON.stringify(answers.slice(1))]).toStrictEqual([
            [false, []],
            { lines: [] },
            expect.stringContaining('opened, pid 8'),
        ]);
    });

    test('the memory read with Spwn closed answers every row the engine kept, or one store of any part of the program, and leaves the home as it was', async () => {
        // Given - a memory the engine of the whole program wrote, then closed
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        mkdirSync(state, { mode: 0o700, recursive: true });
        const folder = await heldAt(home, state);
        const lock = await folder.lock('engine.lock');
        const shut = await declaredCore(kernel).remember(folder, kernel.self.uid);
        await shut();
        const db = new Database(join(state, 'memory.db'));
        db.run('INSERT INTO row VALUES (?, ?, ?)', [
            'setup.name',
            'this-mac',
            new TextEncoder().encode('{"kind":"setup-name","name":"studio"}'),
        ]);
        db.close();
        const locked = await dumpedIn(home);
        if ('release' in lock) {
            await lock.release();
        }
        await folder.close();
        const before = readdirSync(state).toSorted();

        // When - it is dumped whole, by a store of a machine's part, by one that is empty, and by none there is
        const row = {
            document: '{"kind":"setup-name","name":"studio"}',
            key: 'this-mac',
            store: 'setup.name',
        };
        const read = [
            await dumpedIn(home),
            await dumpedIn(home, '--store', 'setup.name'),
            await dumpedIn(home, '--store', 'machine.machines'),
            await dumpedIn(home, '--store', 'missing'),
        ];

        // Then - refused while an engine holds it, answered once none does, and nothing is made beside it
        expect(locked).toBe(engineHeld.code);
        expect(read).toStrictEqual([
            { rows: [row] },
            { rows: [row] },
            { rows: [] },
            'memory.no-store',
        ]);
        expect(readdirSync(state).toSorted()).toStrictEqual(before);
    });

    test('the memory read where Spwn never ran answers no row and makes nothing', async () => {
        // Given - a home with no folder of the program's state
        const home = short();

        // When - the memory is dumped
        const read = await dumpedIn(home);

        // Then - no row, and nothing in the home
        expect([read, readdirSync(home)]).toStrictEqual([{ rows: [] }, []]);
    });
});

async function standaloneCalls(): Promise<void> {
    // Given - a private home with no engine listening
    const home = short();

    const calls = await aloneIn(home);

    // Then - the offline list and its handlers agree on the five available commands
    expect([unheld, calls.map((call) => call.meta().name)]).toStrictEqual([
        ['engine.doctor', 'engine.logs', 'memory.dump', 'engine.status', 'engine.uninstall'],
        ['engine.doctor', 'engine.logs', 'engine.uninstall', 'memory.dump', 'engine.status'],
    ]);
}

async function closedStatus(): Promise<void> {
    // Given - a private home with no engine listening
    const home = short();

    const answers = await answered(home, ['engine', 'status']);

    // Then - status reports a closed engine and the socket for this home
    expect(answers).toStrictEqual([
        {
            open: false,
            pid: 0,
            since: '',
            socket: join(home, '.local', 'state', 'spwn-next', 'engine.sock'),
        },
    ]);
}
