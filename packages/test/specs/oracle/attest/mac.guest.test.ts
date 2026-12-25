import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { guestMarker, guestNamed } from '../../../double/src/bin.ts';
import { macOS } from '../../../double/src/held-systems.ts';
import { settled } from '../../../double/src/settle.ts';
import { shapesOn, strange } from '../../__setup__/shapes.ts';

// invariant: a real program is asked on a marked throwaway Mac alone, in the words of no language.
function real(argv: readonly string[], cwd = tmpdir()) {
    const marker = existsSync(guestMarker) ? readFileSync(guestMarker, 'utf8') : '';
    if (process.platform !== 'darwin' || guestNamed(marker) === undefined) {
        throw new Error(`${guestMarker} names no throwaway Mac: nothing is asked here`);
    }
    const run = Bun.spawnSync([...argv], {
        cwd,
        env: { LC_ALL: 'C', PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
    });
    return {
        exit: run.exitCode ?? -1,
        stderr: run.stderr.toString(),
        stdout: run.stdout.toString(),
    };
}

// value: the counts of the kernel's memory by the two programs that say them, `sysctl` and `vm_stat`.
const pages = {
    'vm.page_free_count': 'Pages free',
    'vm.page_pageable_external_count': 'File-backed pages',
    'vm.page_purgeable_count': 'Pages purgeable',
    'vm.page_speculative_count': 'Pages speculative',
};

// value: how many pages of 16 KiB a count may move by while three programs start one after another.
const moving = 4096;

function said(stdout: string, name: string): number {
    return Number(new RegExp(`^${name}: +(\\d+)\\.?$`, 'mu').exec(stdout)?.[1] ?? Number.NaN);
}

describe('mac.guest', () => {
    afterEach(settled);

    test.each(shapesOn('macos').map(([argv, marks]) => [argv.join(' '), argv, marks] as const))(
        '%s is written by a real Mac as the model writes it',
        (_, argv, marks) => {
            // Given - what this Mac says now, and what the model does
            const answer = real(argv);
            const model = macOS(packageData()).boot({}).run(argv);

            // Then - both succeed, and the model says no line of a shape this Mac does not
            expect([answer.exit, answer.stderr, model.exit]).toStrictEqual([0, '', 0]);
            expect(strange(marks, model.stdout, answer.stdout)).toStrictEqual([]);
        },
    );

    test('the pages `sysctl` counts are those `vm_stat` names, so a meter may read either', () => {
        // Given - the four counts, read between two answers of `vm_stat`
        const before = real(['vm_stat']).stdout;
        const kernel = real(['sysctl', ...Object.keys(pages)]).stdout;
        const after = real(['vm_stat']).stdout;

        // Then - each is within what `vm_stat` said just before and just after
        const apart = Object.entries(pages).filter(([name, title]) => {
            const [low = 0, high = 0] = [said(before, title), said(after, title)].toSorted(
                (a, b) => a - b,
            );
            const count = said(kernel, name);
            return !(count >= low - moving && count <= high + moving);
        });
        expect(before).toContain('(page size of 16384 bytes)');
        expect(apart).toStrictEqual([]);
    });

    test('a folder its user can not read is refused by both, and has no size when it is the one asked for', () => {
        // Given - a folder closed by its mode that holds a file, on this Mac and in the model
        const home = mkdtempSync(join(tmpdir(), 'closed-'));
        mkdirSync(join(home, 'kept/closed'), { recursive: true });
        writeFileSync(join(home, 'kept/closed/file'), 'x\n');
        writeFileSync(join(home, 'kept/open'), 'x\n');
        chmodSync(join(home, 'kept/closed'), 0);
        const model = macOS(packageData()).boot({ 'kept/closed/file': 'x\n', 'kept/open': 'x\n' });
        model.state.modes[`${model.state.home}/kept/closed`] = 0;

        // When - each is asked for the folder above it, and for the folder itself
        const asked = ['kept', 'kept/closed'].map((path) => ['du', '-skPx', path]);
        const answers = asked.map((words) => real(words, home));
        const models = asked.map((words) => {
            const { exit, stderr, stdout } = model.run(words);
            return { exit, stderr, stdout };
        });
        chmodSync(join(home, 'kept/closed'), 0o700);
        rmSync(home, { recursive: true });

        // Then - what can be read is counted, and the closed folder itself is said on stderr alone
        const stderr = 'du: kept/closed: Permission denied\n';
        expect(answers).toStrictEqual([
            { exit: 1, stderr, stdout: '4\tkept\n' },
            { exit: 1, stderr, stdout: '' },
        ]);
        expect(models).toStrictEqual(answers);
    });
});
