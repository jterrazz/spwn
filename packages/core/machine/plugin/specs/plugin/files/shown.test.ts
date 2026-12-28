import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { machineOf } from '../../../../../extension/__tests__/support/machine.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import {
    applied,
    guarded,
    home,
    manifestOf,
    planned,
    plugin,
    roots,
} from '../../../__tests__/plugin/files/home.ts';
import { digestOf } from '../../../internal/application/seen.ts';
import { blocksFile } from '../../../internal/domain/placed.ts';

// value: what a step is handed on its input, as text.
function handedOf(step: Step | undefined): string {
    return new TextDecoder().decode(step?.input()?.reveal());
}

function sum(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

// value: the digest of a plan of one step of those words, whose command is the same whatever they are.
function digest(does: string): string {
    return digestOf(machineOf(), [{ plugin, step: writes(does, ['true']) }]);
}

// value: an invented token, as a header carries it.
const token = `tk-${'4f9Zq7'.repeat(6)}`;

describe('shown', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: the words of a step that places a file, which the plan shows and its digest reads, hold the whole
    // sha256 of what lands and every line that comes or goes: all of them on a first placing, and only the lines that
    // change over the text Spwn placed before, a line end lost at the end of the file among them.
    test('a plan shows the lines a file brings, then the lines a changed file changes, under its whole sum', async () => {
        // Given - a home, a file placed, then the same file with one line changed, one added and its last line end gone
        const at = home();
        const files = [{ from: 'starship.toml', to: '~/.config/starship.toml' }];
        const one = 'format = "$all"\n[git_branch]\nsymbol = "g "\n';
        const two = 'format = "$all"\n[git_branch]\nsymbol = "b "\n[sudo]\ndisabled = false';

        // When - the first plan is read and carried, then the second plan is read
        const first = await planned(at, manifestOf(files, [one]));
        await applied(at, manifestOf(files, [one]));
        const second = await planned(at, manifestOf(files, [two]), {
            plugin,
            sum: `sha256:${'e'.repeat(64)}`,
        });
        const same = await planned(at, manifestOf(files, [one]));

        // Then - each plan says its lines and the whole sum; a file that is the one placed plans nothing
        expect([
            first.map((given) => given.step.does()),
            second.map((given) => given.step.does()),
            same,
        ]).toStrictEqual([
            [
                [
                    `${plugin}: place ~/.config/starship.toml, 3 lines, mode 0644, sha256 ${sum(one)}:`,
                    '+format = "$all"',
                    '+[git_branch]',
                    '+symbol = "g "',
                ].join('\n'),
            ],
            [
                [
                    `${plugin}: place ~/.config/starship.toml, 5 lines, mode 0644, sha256 ${sum(two)}, over the one Spwn placed before:`,
                    '-symbol = "g "',
                    '+symbol = "b "',
                    '+[sudo]',
                    String.raw`+disabled = false \ no line end`,
                ].join('\n'),
            ],
            [],
        ]);
    });

    test('a file and a block that hold a token are shown with it withheld, and land whole', async () => {
        // Given - a file of three lines, one of them a header, and a block with the same line
        const header = `Authorization: Bearer ${token}`;
        const given = [{ from: 'tool.conf', to: '~/.config/tool.conf' }];

        // When - the step that places the file and the one that keeps the block are read
        const [act] = await planned(home(), manifestOf(given, [`first\n${header}\nlast\n`]));
        const block = blocksFile(
            { plugin, sum: '' },
            { body: [`export H="${header}"`], into: '~/.zshrc', mark: '.mark', was: '' },
        );

        // Then - the lines are there, the token is not, and what each step is handed holds it
        expect(act?.step.does().split('\n').slice(1)).toStrictEqual([
            '+first',
            '+Authorization: Bearer withheld',
            '+last',
        ]);
        expect(block.does()).toContain('`export H="Authorization: Bearer withheld"`');
        expect([act?.step, block].map((step) => handedOf(step).includes(token))).toStrictEqual([
            true,
            true,
        ]);
    });

    // invariant: two files that differ by one byte never share a plan's digest, whatever their line count and the
    // first digits of their sums: the digest reads the whole sum and the lines.
    test('the digest of a plan moves with one byte of a file it places', async () => {
        // Given - two files of one line each, one byte apart, and a letter a terminal would obey in a third
        const at = home();
        const files = [{ from: 'f', to: '~/.config/f' }];

        // When - each is planned
        const [a] = await planned(at, manifestOf(files, ['alias l=ls\n']));
        const [b] = await planned(at, manifestOf(files, ['alias l=lz\n']));
        const [c] = await planned(at, manifestOf(files, ['a\u001B[2Jb\u202E c\r\n']));

        // Then - the words differ, so the digests do; the control letters are drawn by their codes
        expect([
            digest(a?.step.does() ?? '') === digest(b?.step.does() ?? ''),
            a?.step.does().includes(sum('alias l=ls\n')),
            c?.step.does().split('\n').slice(1),
        ]).toStrictEqual([false, true, [String.raw`+a\x1b[2Jb\x202e c\x0d`]]);
    });

    // invariant: the text of a file is data, which the guard of a user step does not read as words: a file that names
    // a program that reaches root is placed as any other. The script of the step and every other word are still read.
    test('a file whose text names sudo and su is placed, and a step that runs one is still refused', async () => {
        // Given - a home and the files of a shell: a prompt with a module named sudo, an alias of it, a comment on su
        const at = home();
        const files = [
            { from: 'starship.toml', to: '~/.config/starship.toml' },
            { from: 'aliases.zsh', 'include-in': '~/.zshrc' },
        ];
        const texts = ['[sudo]\ndisabled = false\n', "alias please='sudo '\n# su to root\n"];
        const manifest = manifestOf(files, texts);

        // When - the plan is judged by the guard, carried, and a step that names sudo in its words is judged too
        const steps = await planned(at, manifest);
        const judged = guarded(steps);
        const carried = await applied(at, manifest);
        const climbing = guarded([{ step: writes('climb', ['/bin/sh', '-c', 'sudo true']) }]);
        const unmarked = guarded(steps.map(({ step }) => ({ step })));

        // Then - the files are placed; the climbing step is refused, and so is a text no step says is data
        expect([
            judged,
            carried,
            readFileSync(join(at, '.config/starship.toml'), 'utf8'),
            climbing,
            unmarked.split('\n')[0],
        ]).toStrictEqual([
            '',
            { exits: [0, 0, 0], said: [] },
            texts[0],
            `plugins.escalates: ${plugin}: climb`,
            `plugins.escalates: ${plugin}: ${plugin}: place ~/.config/starship.toml, 2 lines, mode 0644, sha256 ${sum(texts[0] ?? '')}`,
        ]);
    });

    // invariant: a path with a space is read back whole by the plan: a file placed there once is found there, and the
    // next plan plans nothing.
    test('a whole file at a path with a space is placed once, and the next plan is empty', async () => {
        // Given - a home and a file that lands under a folder whose name holds a space
        const at = home();
        const rel = 'Library/Application Support/tool/config';
        const manifest = manifestOf([{ from: 'config', to: `~/${rel}` }], ['a = 1\n']);

        // When - applied twice, then changed and applied again
        const first = await applied(at, manifest);
        const second = await applied(at, manifest);
        const third = await applied(
            at,
            manifestOf([{ from: 'config', to: `~/${rel}` }], ['a = 2\n']),
            {
                plugin,
                sum: `sha256:${'e'.repeat(64)}`,
            },
        );

        // Then - one step, then none, then the change
        expect([first, second, third, readFileSync(join(at, rel), 'utf8')]).toStrictEqual([
            { exits: [0], said: [] },
            { exits: [], said: [] },
            { exits: [0], said: [] },
            'a = 2\n',
        ]);
    });
});
