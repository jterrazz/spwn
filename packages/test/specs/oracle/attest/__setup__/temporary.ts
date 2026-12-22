import { onTestFinished } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// value: a folder of one test, gone when the test ends.
export function temporary(): string {
    const at = mkdtempSync(join(tmpdir(), 'committed-'));
    onTestFinished(() => {
        rmSync(at, { force: true, recursive: true });
    });
    return at;
}
