import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { runJob } from '../__setup__/job.ts';
import { repository } from '../__setup__/repository.ts';
import type { Suite } from '../__setup__/suites.ts';

// value: a suite that fails only while a tracer is attached to it, as a suite with a clock does when strace slows it.
const suite: Suite = {
    class: 'linux-any',
    command: ['sh', '-c', '! grep -q "^TracerPid:[[:space:]]*[1-9]" /proc/self/status'],
    flaky: false,
    heavy: false,
    id: 'tracer',
    seconds: 1,
};

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const traced = process.platform === 'linux' && Bun.which('strace') !== null;

describe('retry', () => {
    test('gives the plain run the exit of a suite that failed only under strace, and keeps nothing of it', async () => {
        if (!traced) {
            return;
        }

        // Given - a suite that fails when traced and passes plain
        const repo = repository({ 'core/a.ts': 'export const a = 1;\n' });
        const out = mkdtempSync(join(tmpdir(), 'runner-retry-'));
        made.push(repo.root, out);

        // When - it runs with the cache on
        const result = await runJob(repo.root, suite, out, true);

        // Then - its exit is the plain run's, and no digest keys it
        expect([result.exit, result.digest, result.unkeyable]).toStrictEqual([
            0,
            undefined,
            ['the traced run failed, and the plain run decides its exit'],
        ]);
    });
});
