import { libraryName } from '@spwn/core';
import { realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { declared } from '@spwn/engine/declared';
import { describe, expect, test } from 'vitest';

import { placing } from '../../../application/command/placed.ts';

describe('placed', () => {
    // invariant: a path the owner types is sent absolute, from the folder he stands in and his home, so the engine
    // reads the file he named (E2E-FIX-A #1); a Library name, a place of a machine, an absolute path and nothing are
    // sent as typed.
    test.each([
        ['Machinefile', '/u/p/Machinefile'],
        ['./Machinefile', '/u/p/Machinefile'],
        ['../x/dev.yaml', '/u/x/dev.yaml'],
        ['machines/dev.yaml', '/u/p/machines/dev.yaml'],
        ['~/imp/machinefile.yaml', '/home/o/imp/machinefile.yaml'],
        ['~', '/home/o'],
        ['/etc/Machinefile', '/etc/Machinefile'],
        ['@spwn/base', '@spwn/base'],
        ['laptop', 'laptop'],
        ['dev:/tmp/x', 'dev:/tmp/x'],
        ['', ''],
    ])('%s is sent as %s', relativePath);

    test('only Machinefile inputs preserve bare Library names', libraryInputs);

    test('with no home, ~ is sent as typed', missingHome);
});

function relativePath(typed: string, sent: string): void {
    const place = placing('/u/p', '/home/o', libraryName);

    const placed = place(typed, 'machinefile.plan');

    expect(placed).toBe(sent);
}

function missingHome(): void {
    const place = placing('/u/p', undefined, libraryName);

    const placed = place('~/x', 'plugins.import');

    expect(placed).toBe('~/x');
}

function libraryInputs(): void {
    const kernel = realKernel(() => {
        throw new Error('the proof ends no process');
    });
    const program = new Program({ calls: declared(kernel), name: 'spwn' });
    const place = placing('/u/p', '/home/o', libraryName);
    expect(
        program.placed(['images', 'build', 'kit', '@studio/base', 'machines/dev.yaml'], place),
    ).toStrictEqual([
        'images',
        'build',
        'kit',
        '@studio/base',
        'project:%2Fu%2Fp/machines/dev.yaml',
    ]);
    expect(program.placed(['plugins', 'import', 'imp'], place)).toStrictEqual([
        'plugins',
        'import',
        '/u/p/imp',
    ]);
    expect(program.placed(['machinefile', 'plan', 'imp'], place)).toStrictEqual([
        'machinefile',
        'plan',
        'imp',
    ]);
    expect(program.placed(['machinefile', 'explain', '--file=imp'], place)).toStrictEqual([
        'machinefile',
        'explain',
        '--file=imp',
    ]);
}
