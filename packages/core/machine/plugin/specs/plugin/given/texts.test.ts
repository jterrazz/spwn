import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Witness, witnessed } from '../../../../../engine/host/told.ts';
import { withDocuments } from '../../../../../extension/filed.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import { claude, codex, owner, ran } from '../../../__tests__/plugin/shell.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { blocksServer, entersServer, unentersServer } from '../../../internal/domain/agented.ts';
import { fed, runsScript, whole } from '../../../internal/domain/handed.ts';
import { mergesFile, unmergesFile } from '../../../internal/domain/joined.ts';
import { blocksFile, placesFile } from '../../../internal/domain/placed.ts';
import { installs } from '../../../internal/domain/steps.ts';

// value: a text no word of a step may hold, joined here so that no file holds it whole.
const planted = ['planted', 'text', '7f3a'].join('-');
const mark = '.local/share/spwn/files/one';
const added = [{ path: ['key'], value: planted }];
const merging = { added, gone: added, mark, record: planted, rel: '.conf.json' };
const file = { holds: '0'.repeat(64), mark, mode: '0644', rel: '.conf', text: planted };
const block = { body: [planted], into: '~/.zshrc', mark, was: '' };
const none = { body: '', held: new Map(), source: 'sha256:0' };

function answered(
    words: readonly string[],
    stdin: 'ignore' | Uint8Array,
): readonly [number, string] {
    const done = Bun.spawnSync([...words], { stderr: 'pipe', stdin, stdout: 'pipe' });
    return [done.exitCode ?? -1, done.stdout.toString()];
}

function scripted(script: Readonly<Record<string, string>>, body = ''): readonly Step[] {
    const method = { manager: 'script', names: [], script } as const;
    return installs('tool', {}, method, { ...none, body });
}

// value: each step that carries a text, by what it does.
const carrying: readonly (readonly [string, readonly Step[]])[] = [
    ['a file placed', [placesFile(owner, file)]],
    ['a block written', [blocksFile(owner, block)]],
    ['a file merged', [mergesFile(owner, merging)]],
    ['a merge taken back', [unmergesFile(owner.plugin, merging)]],
    ['a server entered', [entersServer(owner, claude, 'lore', { before: null, now: planted })]],
    ['a server taken back', [unentersServer(owner.plugin, claude, 'lore', planted)]],
    ['a block of a server', [blocksServer(owner.plugin, codex, 'lore', planted)]],
    ['a script written in its plugin', scripted({ run: `echo ${planted}` })],
    ['a script fetched', scripted({ url: 'https://get.example/x.sh' }, `echo ${planted}`)],
];

type Told = (shell: string) => readonly [exit: number, output: string];

// value: scripts each with one thing a shell can read otherwise from a text than from its words, and what it answers.
const scripts: readonly (readonly [string, string, Told])[] = [
    [
        'a here-document',
        "#!/bin/sh\ncat <<EOF\nit's $((40 + 2)) \\$HOME\nEOF\ncat <<'EOF'\n$HOME\nEOF\n",
        () => [0, "it's 42 $HOME\n$HOME\n"],
    ],
    ['a here-document that ends it', 'cat <<EOF\none\nEOF', () => [0, 'one\n']],
    ['an exit in its middle', 'echo one\nexit 7\necho two\n', () => [7, 'one\n']],
    ['a failure under `set -e`', 'set -e\necho one\nfalse\necho two\n', () => [1, 'one\n']],
    ['a failure as its last line', 'echo one\n(exit 9)\n', () => [9, 'one\n']],
    ['its name and its arguments', `printf '%s,%s' "$0" "$#"\n`, (shell) => [0, `${shell},0`]],
    ['no end to its last line', 'echo one\necho two', () => [0, 'one\ntwo\n']],
    [
        'an `exec` as its end',
        'trap \'echo never\' EXIT\nexec /bin/sh -c "echo one"\necho two\n',
        () => [0, 'one\n'],
    ],
    ['a read of its own input', 'read -r line || echo "none[$line]"\n', () => [0, 'none[]\n']],
    ['a trap of its end', "trap 'echo last' EXIT\necho one\n", () => [0, 'one\nlast\n']],
];

describe('texts', () => {
    const home = mkdtempSync(join(tmpdir(), 'spwn-texts-'));

    afterAll(() => {
        rmSync(home, { force: true, recursive: true });
    });

    // invariant: other programs of the machine read the words of a command, and a guest's agent keeps them.
    test.each(carrying)('%s holds its text on its input, and in no word', (_does, steps) => {
        // Given - the step, when its words and its input are read
        const words = steps.flatMap((step) => step.run()).join('\n');
        const inputs = steps.map((step) => new TextDecoder().decode(step.input()?.reveal()));

        // Then - the text is in the input alone
        expect([
            steps.length,
            words.includes(planted),
            inputs.join('').includes(planted),
        ]).toStrictEqual([1, false, true]);
    });

    test.each([
        ['a file', placesFile(owner, file).given(fed(['', 'x x x file .conf'], 'par'))],
        ['a block', blocksFile(owner, block).given(fed([''], 'par'))],
        ['a server', blocksServer(owner.plugin, codex, 'lore', 'x').given(fed([], 'par'))],
    ])('%s whose text was cut on its way is not written', (_what, step) => {
        // Given - a home with a file of the owner's
        writeFileSync(join(home, '.zshrc'), 'his\n');

        // When - the step reads a text that ends too soon
        const exit = ran(home, step);

        // Then - it fails, and the owner's file is as it was
        expect([exit, readFileSync(join(home, '.zshrc'), 'utf8')]).toStrictEqual([1, 'his\n']);
    });

    test('a preview names the address an inline script fetches from', async () => {
        // Given - a plugin whose script asks an address itself
        const manifest =
            "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        script:\n            - run: curl https://get.example/tool\n              installed-if: { path: ~/.tool }\n";
        const dev = inWorld('linux', { beside: new Map([['tool', manifest]]), store: false });
        const witness = new Witness();
        const key = dev.part.keys?.find((one) => one.name === 'plugins');

        // When - it is planned before a witness, as a preview is
        const context = withDocuments(witnessed(background(), witness), new Map(), new Map());
        await key?.prepare?.(context, dev, '["tool"]', []);

        // Then - the address is told
        expect(witness.plugins().map((one) => one.fetches)).toStrictEqual([
            ['https://get.example/tool'],
        ]);
    });

    // invariant: a script runs as `-c` runs its words: its name, its arguments, its exit, and the end of an input where
    // it reads its own; one cut on its way runs no line.
    test.each(
        ['/bin/sh', '/bin/bash'].flatMap((shell) => scripts.map((one) => [shell, ...one] as const)),
    )('%s runs a script with %s as its words, or not at all', (shell, _what, body, told) => {
        // Given - the script run as words
        const asWords = answered([shell, '-c', body], 'ignore');

        // When - it is run from the input, and from an input cut before its end
        const handed = answered(runsScript(shell), whole([], body).reveal() ?? new Uint8Array());
        const cut = answered(runsScript(shell), fed([], body).reveal() ?? new Uint8Array());

        // Then - the first two are the same, and the last ran nothing
        expect([asWords, handed, cut]).toStrictEqual([told(shell), told(shell), [125, '']]);
    });
});
