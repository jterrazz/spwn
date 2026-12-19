import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

// value: a stand-in run whose `mktemp` is the one handed: in a folder and a home of its own, each holding a file that
// must outlive the run.
function ran(mktemp: (cwd: string) => string) {
    const cwd = folder('cwd');
    const home = folder('home');
    const bin = folder('bin');
    const script = join(folder('script'), 'spwn-opened');
    writeFileSync(join(cwd, 'kept'), '');
    writeFileSync(join(home, 'kept'), '');
    mkdirSync(join(home, '.local'));
    writeFileSync(join(bin, 'mktemp'), `#!/bin/sh\n${mktemp(cwd)}\n`, { mode: 0o755 });
    writeFileSync(
        script,
        standIn({
            engine: '/nonexistent',
            node: process.execPath,
            opening: internalEngine,
            program: '/bin/true',
        }),
        {
            mode: 0o755,
        },
    );
    const run = spawnSync('/bin/sh', [script, 'status'], {
        cwd,
        encoding: 'utf8',
        env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
    });
    return { cwd, home, run };
}

describe('refused', () => {
    test.each([
        ['mktemp fails', () => 'exit 1', () => 'mktemp failed'],
        [
            'mktemp answers the run’s own folder',
            (cwd: string) => `echo '${cwd}'`,
            (cwd: string) => `mktemp answered '${cwd}'`,
        ],
        [
            'mktemp answers a folder outside /tmp/s.',
            (cwd: string) => `mkdir -p '${cwd}/sub' && echo '${cwd}/sub'`,
            (cwd: string) => `mktemp answered '${cwd}/sub'`,
        ],
    ])('refuses a short home it did not make, and removes nothing, when %s', (_, mktemp, why) => {
        // Given - a run whose mktemp makes no short home of the stand-in's own
        const { cwd, home, run } = ran(mktemp);

        // Then - the run is refused, and its folder and its home are left whole
        expect(run.status).toBe(125);
        expect(run.stderr).toBe(`the stand-in made no short home of its own: ${why(cwd)}\n`);
        expect(existsSync(join(cwd, 'kept'))).toBe(true);
        expect(existsSync(join(home, 'kept'))).toBe(true);
    });
});
