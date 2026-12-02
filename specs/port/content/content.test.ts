import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { tree } from '../__setup__/differential.ts';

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
