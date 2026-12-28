import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { standIn } from '../../__setup__/stand-in.js';
import { looking, rowsOf, stuckIn } from '../../__setup__/stuck.js';

const made: string[] = [];

function folder(name: string): string {
    const at = mkdtempSync(join(tmpdir(), `stuck-${name}-`));
    made.push(at);
    return at;
}

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

describe('stuck', () => {
    test('a command of a story that does not end is named with every process under it, once, and left running', async () => {
        // Given - a command that began and never ends, run through the stand-in
        const program = join(folder('program'), 'spwn');
        writeFileSync(program, '#!/bin/sh\necho begun\nexec sleep 47\n', { mode: 0o755 });
        const opened = join(folder('script'), 'spwn-opened');
        const node = process.execPath;
        writeFileSync(opened, standIn({ engine: '/none', node, opens: program, program }), {
            mode: 0o755,
        });
        const command = spawn(opened, ['status', '--json'], {
            cwd: folder('cwd'),
            detached: true,
            env: { HOME: folder('home'), PATH: '/usr/bin:/bin' },
        });
        await once(command.stdout, 'data');

        // When - the stories are looked at twice
        const texts: string[] = [];
        const say = (text: string): void => {
            texts.push(text);
        };
        const look = looking({ long: 0, program: opened, say });
        await look();
        await look();
        const running = command.exitCode;
        const ended = once(command, 'exit');
        process.kill(-(command.pid ?? 0), 'SIGTERM');
        await ended;

        // Then - its words and the program under it are said once, and the look did not end it
        expect(texts).toHaveLength(1);
        expect(texts.join('')).toContain(`${opened} status --json`);
        expect(texts.join('')).toMatch(/under \d+ \S+ \d+s sleep 47/u);
        expect(running).toBeNull();
    }, 20_000);

    test('a command within its time, and one that is no story, are not named', () => {
        // Given - a table of a command just begun, and of an old one of another program
        const rows = rowsOf('  7 1 S 00:03 /x/spwn-opened status\n  8 1 S 2-01:00:09 /bin/other\n');

        // Then - none is stuck at 12 seconds, and the first is at 3
        expect(stuckIn(rows, '/x/spwn-opened', 12)).toStrictEqual([]);
        expect(stuckIn(rows, '/x/spwn-opened', 3)).toStrictEqual([[rows[0]]]);
        expect(rows[1]?.age).toBe(176_409);
    });
});
