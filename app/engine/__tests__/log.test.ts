import type { Line } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import {
    appendFileSync,
    chmodSync,
    existsSync,
    linkSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    renameSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { One } from '../guarded.ts';
import { Life } from '../life.ts';
import { Log, logBytes, logFile, logFolder, logged, logOlder } from '../log.ts';
import { write } from '../serve.ts';
import { cleared, heldAt, local, short } from './__setup__/ground.ts';
import { logCases } from './__setup__/logs.ts';

const kernel = realKernel(() => {
    throw new Error('the process was asked to end');
});

afterEach(() => {
    cleared();
});

// value: a home of the proof's own, the engine's folder of state in it held as the engine holds it, and a folder of
// another program beside it holding a file of its own.
async function attacked(): Promise<{
    readonly folder: Awaited<ReturnType<typeof heldAt>>;
    readonly logs: string;
    readonly theirs: string;
}> {
    const home = short();
    const state = join(home, '.local', 'state', 'spwn-next');
    const folder = await heldAt(home, state);
    const theirs = join(home, 'theirs');
    mkdirSync(theirs, { mode: 0o700 });
    writeFileSync(join(theirs, 'kept'), 'theirs\n', { mode: 0o600 });
    return { folder, logs: join(state, logFolder), theirs };
}

// value: a wait that ends at once, for a read that never follows.
async function wait(): Promise<void> {
    await Promise.resolve();
}

// value: the sentence the log's opening was refused with, none when it opened; a log that opened is closed.
async function opening(folder: Awaited<ReturnType<typeof heldAt>>): Promise<string | undefined> {
    const file = await logged(folder);
    if (file instanceof FailureError) {
        return file.message;
    }
    await file.closed();
    return undefined;
}

describe('log', () => {
    // invariant: the log the engine writes in its own folder is read as the port `Log` says: a folder held as the
    // engine holds it, its log opened as the engine opens it, and each line written by the engine's own writer.
    logCases('testTheLogOfTheEnginesFolderKeepsThePort', async () => {
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const system = await local(home, state);
        const folder = await system.held(state);
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        const file = await logged(folder);
        if (!('written' in file)) {
            throw file;
        }
        return {
            log: new Log({ every: 10, folder, wait: system.wait }),
            write: async (from, says) => {
                write(file, system.now(), { about: from, says });
                await file.written();
            },
        };
    });

    test("a folder of the log that is a link to another program's folder refuses the log, and nothing is written there", async () => {
        // Given - the folder of the log a link to another program's folder
        const g = await attacked();
        symlinkSync(g.theirs, g.logs);

        // When - the log is opened
        const refused = await opening(g.folder);

        // Then - refused as a link, and the other folder holds its own file alone
        expect([
            refused?.endsWith(`${g.logs} is a link, or no folder`),
            existsSync(join(g.theirs, logFile)),
        ]).toStrictEqual([true, false]);
    });

    test('a folder of the log that others may read refuses the log', async () => {
        // Given - the folder of the log made at 0755
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        chmodSync(g.logs, 0o755);

        // When - the log is opened
        const refused = await opening(g.folder);

        // Then - refused by its mode
        expect(refused?.endsWith(`${g.logs} is not yours alone with mode 0700`)).toBe(true);
    });

    test("a log that is a link to another program's file refuses the log, and that file is untouched", async () => {
        // Given - the log a link to another program's file
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        symlinkSync(join(g.theirs, 'kept'), join(g.logs, logFile));

        // When - the log is opened
        const refused = await opening(g.folder);

        // Then - refused as a link, and the other file holds its own bytes alone
        expect([
            refused?.endsWith(`${g.logs}/${logFile} is a link`),
            readFileSync(join(g.theirs, 'kept'), 'utf8'),
        ]).toStrictEqual([true, 'theirs\n']);
    });

    test.each([
        ['a second name of another file', 'linked'],
        ['readable by others', 'open'],
    ] as const)(
        'a log that has %s is not a file of its own, and refuses the log',
        async (_case, how) => {
            // Given - the log a hard link to another program's file, or a file of the log others may read
            const g = await attacked();
            mkdirSync(g.logs, { mode: 0o700 });
            const file = join(g.logs, logFile);
            if (how === 'linked') {
                linkSync(join(g.theirs, 'kept'), file);
            } else {
                writeFileSync(file, '', { mode: 0o644 });
                chmodSync(file, 0o644);
            }

            // When - the log is opened
            const refused = await opening(g.folder);

            // Then - refused as no file of its own, and the other file holds its own bytes alone
            expect([
                refused?.endsWith(`${file} is not a file of its own`),
                readFileSync(join(g.theirs, 'kept'), 'utf8'),
            ]).toStrictEqual([true, 'theirs\n']);
        },
    );

    test("a log grown past its bound that is a link is never moved aside: the link stays, and the other program's file is untouched", async () => {
        // Given - the log a link to another program's file grown past the bound
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        const big = 'x'.repeat(logBytes + 1);
        writeFileSync(join(g.theirs, 'kept'), big, { mode: 0o600 });
        symlinkSync(join(g.theirs, 'kept'), join(g.logs, logFile));

        // When - the log is opened
        const refused = await opening(g.folder);

        // Then - refused, nothing moved aside, the link where it was, and the other file whole
        expect([
            refused?.endsWith('is a link'),
            existsSync(join(g.logs, logOlder)),
            lstatSync(join(g.logs, logFile)).isSymbolicLink(),
            readFileSync(join(g.theirs, 'kept'), 'utf8') === big,
        ]).toStrictEqual([true, false, true, true]);
    });

    test("a log read that is a link to another program's file is refused, and nothing of that file is read", async () => {
        // Given - the folder of the log the engine's own, and its log a link to another program's file
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        writeFileSync(join(g.theirs, 'kept'), 'at\tfrom\tsecret\n', { mode: 0o600 });
        symlinkSync(join(g.theirs, 'kept'), join(g.logs, logFile));
        const seen: Line[] = [];

        // When - the log is read
        const read = await new Log({ every: 10, folder: g.folder, wait })
            .read(background(), false, (lines) => {
                seen.push(...lines);
            })
            .then(() => 'read')
            .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));

        // Then - refused as no log of its own, and no line read
        expect([read.endsWith(`${g.logs}/${logFile}: not a log of its own`), seen]).toStrictEqual([
            true,
            [],
        ]);
    });

    test('a follow waits for a complete line and restarts on truncation or rotation', async () => {
        // Given - the older log and a line split in the middle of a UTF-8 character
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        const file = join(g.logs, logFile);
        const older = join(g.logs, logOlder);
        writeFileSync(older, 't\tf\tolder\n', { mode: 0o600 });
        const rows = new TextEncoder().encode('t\tf\tfirst\nt\tf\tcafé\n');
        writeFileSync(file, rows.subarray(0, -2), { mode: 0o600 });
        const [context, stop] = withCancel(background());
        const ticks = [
            () => {
                appendFileSync(file, rows.subarray(-2, -1));
            },
            () => {
                appendFileSync(file, '\n');
            },
            () => {
                writeFileSync(file, 't\tf\tcut\n');
            },
            () => {
                renameSync(file, older);
                writeFileSync(file, 't\tf\treplacement\n', { mode: 0o600 });
            },
            () => {
                appendFileSync(file, 't\tf\tafter stop\n');
                stop();
            },
        ];
        const log = new Log({
            folder: g.folder,
            wait: async () => {
                (ticks.shift() ?? stop)();
                await wait();
            },
        });

        // When - each tick finishes a write, replaces the log or ends the follow
        const batches: string[][] = [];
        await log.read(context, true, (batch) => {
            batches.push(batch.map((line) => line.says));
        });
        await g.folder.close();

        // Then - each complete line appears once, including the first of each new file
        expect(batches).toStrictEqual([['older', 'first'], ['café'], ['cut'], ['replacement']]);
    });

    test('a follow reads what was left of a log moved aside, and one cut by the end of its engine tells the last lines and says so', async () => {
        // Given - a log followed by an engine that will end
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        const file = join(g.logs, logFile);
        writeFileSync(file, 't\tf\tfirst\n', { mode: 0o600 });
        const [context, stop] = withCancel(background());
        const ticks = [
            () => {
                appendFileSync(file, 't\tf\tleft\n');
                renameSync(file, join(g.logs, logOlder));
                writeFileSync(file, 't\tf\tnext\n', { mode: 0o600 });
            },
            () => {
                appendFileSync(file, 't\tf\tlast\n');
                life.end(true);
                stop();
            },
        ];
        const life = new Life({
            foreign: async () => await Promise.resolve(''),
            senses: { dial: kernel.dial, executable: '', ...kernel.boot },
            state: g.folder.path,
        });
        life.hold({
            ask: stop,
            folder: g.folder,
            one: new One(),
            wait: async () => {
                (ticks.shift() ?? stop)();
                await wait();
            },
        });

        // When - a line is written as the log turns, then another as the engine ends
        const told: string[] = [];
        const ended = await life
            .log()
            .read(context, true, (batch) => {
                told.push(...batch.map((line) => line.says));
            })
            .catch((error: unknown) => (error instanceof FailureError ? error.mode.code : error));
        await g.folder.close();

        // Then - no line is lost, and the follow says it was interrupted
        expect([told, ended]).toStrictEqual([
            ['first', 'left', 'next', 'last'],
            'engine.interrupted',
        ]);
    });

    test('a follow whose engine ends while a batch is told still tells the last line and says so', async () => {
        // Given - a log followed, whose engine ends as its second line is told
        const g = await attacked();
        mkdirSync(g.logs, { mode: 0o700 });
        const file = join(g.logs, logFile);
        writeFileSync(file, 't\tf\tfirst\n', { mode: 0o600 });
        const [context, stop] = withCancel(background());
        const log = new Log({
            ended: () => context.signal.aborted,
            folder: g.folder,
            wait: async () => {
                appendFileSync(file, 't\tf\tnext\n');
                await wait();
            },
        });

        // When - a line is written as the engine ends
        const told: string[] = [];
        const ended = await log
            .read(context, true, (batch) => {
                told.push(...batch.map((line) => line.says));
                if (told.at(-1) === 'next') {
                    appendFileSync(file, 't\tf\tlast\n');
                    stop();
                }
            })
            .catch((error: unknown) => (error instanceof FailureError ? error.mode.code : error));
        await g.folder.close();

        // Then - the last line is told, and the follow says it was interrupted
        expect([told, ended]).toStrictEqual([['first', 'next', 'last'], 'engine.interrupted']);
    });

    test('a log that grows past its bound during a long life is moved aside as it is written, the older lines kept beside it', async () => {
        // Given - the log opened once, as a long life opens it
        const g = await attacked();
        const file = await logged(g.folder);
        if (file instanceof FailureError) {
            throw file;
        }

        // When - more than its bound is written in that one life, then one line more
        const row = `${'r'.repeat(1023)}\n`;
        for (let rows = 0; rows <= logBytes / row.length; rows += 1) {
            file.write(row);
        }
        file.write('last\n');
        await file.closed();
        const now = readFileSync(join(g.logs, logFile), 'utf8');
        const older = readFileSync(join(g.logs, logOlder), 'utf8');

        // Then - the older file holds the bound and more, the log is under it and ends with the last line
        expect([
            older.length > logBytes,
            now.length <= logBytes,
            now.endsWith('last\n'),
        ]).toStrictEqual([true, true, true]);
    });
});
