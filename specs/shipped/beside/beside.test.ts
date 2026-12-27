import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { inside } from '../../../apps/engine/shipped.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const beside = join(tree, 'specs/acceptance/beside-today');
const home = '/private/tmp/beside-today-home';
const log = '/private/tmp/runs.log';

function read(name: string): string {
    return readFileSync(join(beside, name), 'utf8');
}

// value: what `count.py` ends with over a run of two openings whose trace holds the lines given, and why it is red.
function counted(trace: readonly string[], dtrace = '') {
    const run = mkdtempSync(join(tmpdir(), 'beside-'));
    try {
        const written = {
            'calls.txt': '102 0 status\n',
            'dtrace.log': dtrace,
            'phases.txt':
                '100 dtrace 9\n101 engine 10\n102 idle-start\n103 idle-end\n104 engine-again 20\n105 done\n',
            'trace.txt': `${trace.join('\n')}\n`,
        };
        for (const [name, text] of Object.entries(written)) {
            writeFileSync(join(run, name), text);
        }
        const { exitCode, stderr, stdout } = Bun.spawnSync(
            ['/usr/bin/python3', '-I', join(beside, 'count.py'), run, home, log],
            { timeout: 60_000 },
        );
        const lines = stdout.toString().split('\n');
        return {
            exit: exitCode,
            outside: lines.find((line) => line.startsWith('== written outside')),
            red: lines.filter((line) => line.startsWith('red:')),
            wrong: stderr.toString(),
        };
    } finally {
        rmSync(run, { recursive: true });
    }
}

// value: a line of the trace for each thing a run of the engine or of its command line does.
const client = [
    '102 argv 11 /cli/spwn-next',
    `102 opened 11 spwn-next 0 -2 3 ${home}/.local/state/spwn-next/engine.sock`,
];
function opening(engine: number): readonly string[] {
    const child = engine + 5;
    return [`101 fork ${engine} ${child}`, `101 argv ${child} /bin/df`, `101 exit ${child}`];
}

describe('beside', () => {
    test('the script reads where the engine lies from the one line that declares it, and writes no name of it', () => {
        // Given - the script, the trace it starts, and the line that reads the engine's place
        const script = read('measure.sh');
        const reading = /^INSIDE=.+$/mu.exec(script)?.[0] ?? 'INSIDE=';
        const name = inside.slice(inside.lastIndexOf('/') + 1);

        // When - that line is run over the tree
        const { stdout } = Bun.spawnSync(['/bin/sh', '-c', `${reading}\nprintf %s "$INSIDE"`], {
            env: { PATH: '/usr/bin:/bin', TREE: tree },
            timeout: 60_000,
        });

        // Then - it is the place declared, and neither the script nor the trace names a program of its own
        expect(stdout.toString()).toBe(inside);
        expect(script).not.toContain(name);
        expect(read('measure.d')).not.toMatch(/execname == "/u);
        expect(script).toMatch(/dtrace -s \S+measure\.d .+\$\{BIN:t\} \$\{CLI:t\}/u);
    });

    test('a run whose trace followed each engine is green, with what dtrace says of a path it could not copy in', () => {
        // Given - two openings, each followed, and a word of dtrace that is no loss of the trace
        const trace = [...client, ...opening(10), ...opening(20)];

        // When - the run is counted
        const said = counted(
            trace,
            'dtrace: error on enabled probe ID 4 (ID 9: open): invalid address\n',
        );

        // Then - it ends well, with nothing written outside the engine's own folders
        expect(said).toStrictEqual({
            exit: 0,
            outside: "== written outside the engine's own folders: 0",
            red: [],
            wrong: '',
        });
    });

    test('a run that followed the command line alone, or one engine of two, is red', () => {
        // Given - a trace of clients only, and one that lost the second engine
        // When - each run is counted
        const none = counted(client);
        const one = counted([...client, ...opening(10)]);

        // Then - each ends 1, naming the engines it never saw
        expect([none.exit, none.red]).toStrictEqual([
            1,
            [
                'red: the trace followed nothing of the engine 10',
                'red: the trace followed nothing of the engine 20',
            ],
        ]);
        expect([one.exit, one.red]).toStrictEqual([
            1,
            ['red: the trace followed nothing of the engine 20'],
        ]);
    });

    test('an engine that runs sudo, at its opening or later, is red', () => {
        // Given - two openings, a sudo at the first and one while the engine is idle
        const trace = [
            ...opening(10),
            ...opening(20),
            '101 argv 15 /usr/bin/sudo',
            '102 argv 15 /usr/bin/sudo',
        ];

        // When - the run is counted
        const said = counted(trace);

        // Then - it ends 1 and says how many times
        expect([said.exit, said.red]).toStrictEqual([1, ['red: the engine ran sudo: 2']]);
    });

    test('a run whose trace dtrace dropped a part of is red', () => {
        // Given - two openings, each followed, and what dtrace says when its buffers were full
        const trace = [...opening(10), ...opening(20)];
        const lost = ['dtrace: 41233 drops on CPU 0', 'dtrace: 1 dynamic variable drop'];

        // When - the run is counted
        const said = counted(trace, `${lost.join('\n')}\n`);

        // Then - it ends 1, with each line of dtrace that says so
        expect([said.exit, said.red]).toStrictEqual([
            1,
            lost.map((line) => `red: dtrace lost a part of the trace: ${line}`),
        ]);
    });
});
