import { Database } from 'bun:sqlite';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { tree } from '../__setup__/differential.ts';
import { unclocked } from '../__setup__/stores.ts';

function logIn(text: string): string {
    const home = mkdtempSync(join(tmpdir(), 'enginelog-'));
    const folder = join(home, '.local/state/spwn-next/logs');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'engine.log'), text);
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
});

const dump = '{"call":"memory.dump","input":{}}';

function dumped(at: string, outcome: string): string {
    const document = JSON.stringify({ kind: 'journal-line', at, call: 'devices.forget', outcome });
    const rows = [{ document, key: `${at}/000000`, store: 'journal.lines' }];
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

describe('the memory', () => {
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
