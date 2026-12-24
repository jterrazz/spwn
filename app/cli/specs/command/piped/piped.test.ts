import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import { output } from '../../../infrastructure/outbound/terminal/streams.ts';

// value: the shipped command line's entry, run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the folders the proofs made.
const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a stream whose error a proof raises.
function stream() {
    const heard: ((error: Error) => void)[] = [];
    return {
        on: (_event: 'error', listener: (error: Error) => void) => {
            heard.push(listener);
        },
        raise: (code: string) => {
            for (const listener of heard) {
                listener(Object.assign(new Error(code), { code }));
            }
        },
        write: () => true,
    };
}

describe('piped', () => {
    // invariant: whatever the command, an output closed before it is written ends it with no trace: the reader is a
    // program that ends at once, and the command starts once it is gone.
    test.each([
        ['--help'],
        ['--version'],
        ['doctor'],
        ['doctor --json'],
        ['machines list'],
        ['nothing-of-that-name'],
    ])('« %s » into a reader that is gone says nothing more', async (words) => {
        // Given - a home with no engine
        const home = mkdtempSync(join(tmpdir(), 'spwn-piped-'));
        made.push(home);

        // When - both streams of the command are a pipe nobody reads any more
        const done = Bun.spawn(
            [
                '/bin/bash',
                '-c',
                `{ sleep 0.2; "$1" "$2" ${words} 2>"$HOME/said"; echo "$?" >"$HOME/exit"; } | true; cat "$HOME/said" "$HOME/exit"`,
                'piped',
                process.execPath,
                entry,
            ],
            {
                env: { HOME: home, PATH: '/usr/bin:/bin' },
                stderr: 'pipe',
                stdin: 'ignore',
                stdout: 'pipe',
            },
        );
        const [said, errors] = await Promise.all([
            new Response(done.stdout).text(),
            new Response(done.stderr).text(),
            done.exited,
        ]);

        // Then - no trace of a pipe is said, on either stream
        expect(said + errors).not.toMatch(/EPIPE|broken pipe|at .*\.ts/iu);
        expect(said).toMatch(/\d+\n$/u);
    });

    test('a closed pipe ends the command once, and any other error of a stream is thrown', () => {
        // Given - a stream, and what ends the command
        const told = stream();
        let ended = 0;
        output(told, () => {
            ended += 1;
        });

        // When - its reader is gone, then the disk under it is full
        told.raise('EPIPE');

        // Then - the first ends the command, the second is told
        expect(ended).toBe(1);
        expect(() => {
            told.raise('ENOSPC');
        }).toThrow('ENOSPC');
    });
});
