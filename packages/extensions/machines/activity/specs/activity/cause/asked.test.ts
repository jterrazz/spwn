import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { asked, cut, reading } from '../../../internal/domain/asking.ts';
import type { Answer } from '../../../internal/domain/asking.ts';
import type { System } from '../../../internal/domain/reading.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a machine of that kernel whose every program says the words it was run with, without the end of a line, and
// ends well, save the one that fails; `cat` and the others come first on its path.
function machine(kernel: string, failing: string): string {
    const folder = mkdtempSync(join(tmpdir(), 'asked-'));
    folders.push(folder);
    for (const name of ['cat', 'df', 'ioreg', 'netstat', 'nproc', 'sysctl']) {
        const body =
            name === failing
                ? 'echo half; echo why >&2; exit 3'
                : `printf '%s' "${name}\${1:+ }$*"`;
        writeFileSync(join(folder, name), `#!/bin/sh\n${body}\n`);
    }
    writeFileSync(join(folder, 'uname'), `#!/bin/sh\necho ${kernel}\n`);
    for (const name of ['cat', 'df', 'ioreg', 'netstat', 'nproc', 'sysctl', 'uname']) {
        chmodSync(join(folder, name), 0o755);
    }
    return folder;
}

function ran(kernel: string, failing = ''): { readonly output: string; readonly status: number } {
    const { status, stderr, stdout } = spawnSync('/bin/sh', ['-c', reading], {
        encoding: 'utf8',
        env: { PATH: `${machine(kernel, failing)}:/usr/bin:/bin` },
    });
    return { output: `${stdout}${stderr}`, status: status ?? -1 };
}

function whole(system: System, kernel: string): [string, Answer][] {
    return [
        ['kernel', { exit: 0, said: `${kernel}\n` }],
        ...Object.entries(asked[system]).map(([part, said]): [string, Answer] => [
            part,
            { exit: 0, said },
        ]),
    ];
}

describe('asked', () => {
    test.each([
        ['linux', 'Linux'],
        ['macos', 'Darwin'],
    ] as const)(
        'on %s a real shell runs each program and closes each answer by its mark',
        (...[system, kernel]) => {
            // Given - a machine whose programs say how they were run, and the script run there by a real shell
            const { output, status } = ran(kernel);

            // Then - each part is the answer of its own program
            expect([status, [...cut(output)]]).toStrictEqual([0, whole(system, kernel)]);
        },
    );

    test('a program that fails leaves the others, and says its status and nothing it complained of', () => {
        // Given - a machine whose disk cannot be read
        const { output, status } = ran('Linux', 'df');

        // Then - it alone is not read
        const want = new Map(whole('linux', 'Linux')).set('disk', { exit: 3, said: 'half\n' });
        expect([status, [...cut(output)]]).toStrictEqual([0, [...want]]);
    });

    test('a kernel no meter reads is asked nothing more, and an answer cut before its mark is not there', () => {
        // Given - a kernel of another system, and an answer that ends in the middle
        const { output, status } = ran('Plan9');

        // Then - only its name was asked, and a cut answer holds the parts that were closed
        expect([status, [...cut(output).keys()]]).toStrictEqual([0, ['kernel']]);
        expect([...cut('Linux\n\n== kernel 0\n4\n').keys()]).toStrictEqual(['kernel']);
    });
});
