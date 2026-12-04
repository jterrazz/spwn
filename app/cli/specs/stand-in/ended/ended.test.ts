import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { internalEngine, standIn } from '../../__setup__/stand-in.js';

const made: string[] = [];

function folder(name: string): string {
    const at = mkdtempSync(join(tmpdir(), `stand-in-${name}-`));
    made.push(at);
    return at;
}

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

describe('ended', () => {
    test('ends when the command ends, with its status and every line of both streams, on every system', () => {
        // Given - a command that says one line on each stream and exits 3, run through the stand-in with Spwn Next closed
        const program = join(folder('program'), 'spwn');
        writeFileSync(program, "#!/bin/sh\necho 'on stdout'\necho 'on stderr' >&2\nexit 3\n", {
            mode: 0o755,
        });
        const script = join(folder('script'), 'spwn-opened');
        writeFileSync(
            script,
            standIn({
                engine: '/nonexistent',
                node: process.execPath,
                opening: internalEngine,
                program,
            }),
            {
                mode: 0o755,
            },
        );
        const run = spawnSync('/bin/sh', [script, 'status'], {
            cwd: folder('cwd'),
            encoding: 'utf8',
            env: { HOME: folder('home'), PATH: '/usr/bin:/bin' },
            timeout: 4000,
        });

        // Then - the run ends by itself, as the command did
        expect(run.signal).toBeNull();
        expect(run.status).toBe(3);
        expect(run.stdout).toBe('on stdout\n');
        expect(run.stderr).toBe('on stderr\n');
    });
});
