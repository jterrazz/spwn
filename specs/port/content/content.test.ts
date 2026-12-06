import { Database } from 'bun:sqlite';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { tree } from '../__setup__/settled.ts';
import { unclocked } from '../__setup__/stores.ts';

function laidIn(path: string, text: string): string {
    const home = mkdtempSync(join(tmpdir(), 'enginelog-'));
    mkdirSync(join(home, dirname(path)), { recursive: true });
    writeFileSync(join(home, path), text);
    return home;
}

function logIn(text: string): string {
    return laidIn('.local/state/spwn-next/logs/engine.log', text);
}

function treesOf(homes: readonly string[]): readonly (readonly string[])[] {
    const read = homes.map((home) => tree(home));
    for (const home of homes) {
        rmSync(home, { recursive: true });
    }
    return read;
}

const canceled =
    "2026-12-04T04:58:40Z\tengine\textension.refused: the owner's ssh files, as the engine opens: context canceled\n";

const dump = '{"call":"memory.dump","input":{}}';

function dumped(at: string, outcome: string): string {
    const document = JSON.stringify({ kind: 'journal-line', at, call: 'devices.forget', outcome });
    const rows = [{ document, key: `${at}/000000`, store: 'journal.lines' }];
    return `${JSON.stringify({ answer: { rows } })}\n`;
}

function operationsDumped(kept: readonly (readonly [string, string, string])[]): string {
    const rows = kept.map(([id, call, started]) => ({
        document: JSON.stringify({
            kind: 'operation',
            by: 'owner',
            call,
            id,
            state: 'failed',
            started,
            ended: String(Number(started) + 14),
        }),
        key: id,
        store: 'engine.operations',
    }));
    return `${JSON.stringify({ answer: { rows } })}\n`;
}

function memoryIn(at: string, outcome: string): string {
    const home = mkdtempSync(join(tmpdir(), 'memorydb-'));
    const folder = join(home, '.local/state/spwn-next');
    mkdirSync(folder, { recursive: true });
    const base = new Database(join(folder, 'memory.db'));
    base.run(
        'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID',
    );
    const document = JSON.stringify({ kind: 'journal-line', at, call: 'devices.forget', outcome });
    base.run('INSERT INTO row (store, key, document) VALUES (?, ?, ?)', [
        'journal.lines',
        `${at}/000000`,
        Buffer.from(document),
    ]);
    base.close();
    return home;
}

describe('content', () => {
    test('two engine logs that differ only in time and pid leave the same sum', () => {
        // Given - two homes whose engine logs differ only in their times and their pid
        const first = logIn(
            '2026-12-01T10:11:12Z engine started pid 4242\n2026-12-01T10:11:13Z engine ready\n',
        );
        const second = logIn(
            '2026-12-02T23:59:01Z engine started pid 77\n2026-12-02T23:59:59Z engine ready\n',
        );
        // When - both trees are read
        const read = [tree(first), tree(second)];
        rmSync(first, { recursive: true });
        rmSync(second, { recursive: true });
        // Then - they are the same
        expect(read[0]).toStrictEqual(read[1]);
    });

    test('an engine log whose words differ leaves another sum', () => {
        // Given - two homes whose engine logs differ in a word
        const first = logIn('2026-12-01T10:11:12Z engine started pid 4242\n');
        const second = logIn('2026-12-01T10:11:12Z engine stopped pid 4242\n');
        // When - both trees are read
        const read = [tree(first), tree(second)];
        rmSync(first, { recursive: true });
        rmSync(second, { recursive: true });
        // Then - they differ
        expect(read[0]).not.toStrictEqual(read[1]);
    });

    test('an engine log, whose oracle bytes vary run to run, is compared by its kinds of lines: their order, their count and the line of a canceled opening never change its sum', () => {
        // Given - the log of one life, the same lines in another order, one of them twice, and the line the oracle writes when its quit cancels its opening (two of three oracle runs leave it out)
        const opened = '2026-12-01T10:11:12Z\tengine\topened, pid 4242\n';
        const refused = '2026-12-01T10:11:13Z\tengine\tengine.status refused: call.bad-input\n';
        const ended = '2026-12-01T10:11:14Z\tengine\tended\n';

        // When - the trees are read
        const read = treesOf([
            logIn(`${opened}${refused}${ended}`),
            logIn(`${refused}${opened}${refused}${ended}`),
            logIn(`${opened}${refused}${canceled}${ended}`),
        ]);

        // Then - the three are the same
        expect([read[1], read[2]]).toStrictEqual([read[0], read[0]]);
    });

    test('a line an engine log names otherwise than the list writes, and a file outside the list whose lines only moved, each leave another sum', () => {
        // Given - the opening canceled for another cause; then a file of the home that is in no list, its two lines swapped
        const opened = '2026-12-01T10:11:12Z\tengine\topened, pid 4242\n';
        const deadline = canceled.replace('context canceled', 'context deadline exceeded');
        const other = '.local/state/spwn-next/logs/other.log';

        // When - the trees are read
        const read = treesOf([
            logIn(opened),
            logIn(`${opened}${deadline}`),
            laidIn(other, 'a\nb\n'),
            laidIn(other, 'b\na\n'),
        ]);

        // Then - each pair differs: only a line the list names, in a file it names, is let vary
        expect(read[0]).not.toStrictEqual(read[1]);
        expect(read[2]).not.toStrictEqual(read[3]);
    });

    test('two dumps whose rows differ only in their times are the same answer', () => {
        // Given - two dumps of one journal line, taken at two times
        const first = dumped('2026-12-02T21:51:14.958934432Z', 'refused');
        const second = dumped('2026-12-02T21:51:16.414158069Z', 'refused');
        // When - both are read as the proof reads them
        const read = [unclocked(dump, first), unclocked(dump, second)];
        // Then - they are the same, and neither holds its time
        expect(read[0]).toBe(read[1]);
        expect(read[0]).not.toContain('2026-12-02');
    });

    test('two dumps whose operations differ only in their random ids, their times and so their order are the same answer', () => {
        // Given - two dumps of the same two operations, each run drawing its own ids and times, so the memory orders them otherwise
        const first = operationsDumped([
            ['0f8e', 'machines.create', '1796515955852'],
            ['26d7', 'images.update', '1796515955324'],
        ]);
        const second = operationsDumped([
            ['11aa', 'images.update', '1796515999000'],
            ['ffee', 'machines.create', '1796515999100'],
        ]);
        const other = operationsDumped([
            ['11aa', 'images.update', '1796515999000'],
            ['ffee', 'images.update', '1796515999100'],
        ]);
        // When - each is read as the proof reads it
        const read = [first, second, other].map((one) => unclocked(dump, one));
        // Then - the first two are the same and hold none of their ids or times; an operation of another call is another answer
        expect(read[0]).toBe(read[1]);
        expect([read[0]?.includes('0f8e'), read[0]?.includes('1796515955852')]).toStrictEqual([
            false,
            false,
        ]);
        expect(read[2]).not.toBe(read[0]);
    });

    test('a dump whose row changed is another answer', () => {
        // Given - two dumps taken at the same time, whose outcomes differ
        const first = dumped('2026-12-02T21:51:14.958934432Z', 'refused');
        const second = dumped('2026-12-02T21:51:14.958934432Z', 'answered');
        // When - both are read as the proof reads them
        const read = [unclocked(dump, first), unclocked(dump, second)];
        // Then - they differ
        expect(read[0]).not.toBe(read[1]);
    });

    test('two memory databases whose rows differ only in their times leave the same sum', () => {
        // Given - two homes whose memory holds one journal line, written at two times
        const first = memoryIn('2026-12-02T21:51:14.958934432Z', 'refused');
        const second = memoryIn('2026-12-02T21:51:16.414158069Z', 'refused');
        // When - both trees are read
        const read = [tree(first), tree(second)];
        rmSync(first, { recursive: true });
        rmSync(second, { recursive: true });
        // Then - they are the same
        expect(read[0]).toStrictEqual(read[1]);
    });

    test('a memory database whose row changed leaves another sum', () => {
        // Given - two homes whose journal line differs in its outcome
        const first = memoryIn('2026-12-02T21:51:14.958934432Z', 'refused');
        const second = memoryIn('2026-12-02T21:51:14.958934432Z', 'answered');
        // When - both trees are read
        const read = [tree(first), tree(second)];
        rmSync(first, { recursive: true });
        rmSync(second, { recursive: true });
        // Then - they differ
        expect(read[0]).not.toStrictEqual(read[1]);
    });
});
