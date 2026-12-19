import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// value: a folder of a bare test's own; a cell suite takes its folders from its cell.
export function temporaryFolder(name: string): string {
    const made = mkdtempSync(join(tmpdir(), `${name}-`));
    return realpathSync(made);
}
