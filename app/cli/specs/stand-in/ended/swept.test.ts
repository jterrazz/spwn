import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { internalEngine, standIn } from '../../__setup__/stand-in.js';
import { swept } from '../../__setup__/swept.js';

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

// value: the short homes that name the process handed as their run.
function homesOf(pid: number): readonly string[] {
    return readdirSync('/tmp').filter((name) => {
        try {
            return (
                name.startsWith('s.') && Number(readFileSync(`/tmp/${name}/run`, 'utf8')) === pid
            );
        } catch {
            return false;
        }
    });
}

describe('swept', () => {
    test.each(['SIGTERM', 'SIGKILL'] as const)(
        'leaves no short home once a run ended by %s is swept',
        async (signal) => {
            // Given - a run whose command goes on until it is stopped
            const program = join(folder('program'), 'spwn');
            writeFileSync(program, '#!/bin/sh\necho started\nexec sleep 30\n', { mode: 0o755 });
            const script = join(folder('script'), 'spwn-opened');
            writeFileSync(
                script,
                standIn({
                    engine: '/nonexistent',
                    node: process.execPath,
                    opening: internalEngine,
                    program,
                }),
                { mode: 0o755 },
            );
            const run = spawn('/bin/sh', [script, 'status'], {
                cwd: folder('cwd'),
                detached: true,
                env: { HOME: folder('home'), PATH: '/usr/bin:/bin' },
                stdio: ['ignore', 'pipe', 'ignore'],
            });
            const pid = run.pid ?? 0;
            await once(run.stdout, 'data');
            const [home] = homesOf(pid);

            // When - the run and its command are stopped, then the short homes are swept
            const ended = once(run, 'exit');
            process.kill(-pid, signal);
            await ended;
            swept();

            // Then - the home the run made is gone
            expect(home).toMatch(/^s\.\w{6}$/u);
            expect(homesOf(pid)).toStrictEqual([]);
        },
    );

    test('leaves the home of a living run, and a folder that names no run', () => {
        // Given - the home of a run that is gone, the home of this process and a folder that names none
        const root = folder('root');
        const { pid } = spawnSync('/bin/sh', ['-c', 'exit 0']);
        for (const [name, run] of [
            ['s.gone00', String(pid)],
            ['s.living', String(process.pid)],
            ['s.silent', ''],
        ] as const) {
            mkdirSync(join(root, name));
            writeFileSync(join(root, name, 'run'), run);
        }

        // Then - only the first is swept
        expect(swept(root)).toStrictEqual(['s.gone00']);
        expect(readdirSync(root).toSorted()).toStrictEqual(['s.living', 's.silent']);
    });
});
