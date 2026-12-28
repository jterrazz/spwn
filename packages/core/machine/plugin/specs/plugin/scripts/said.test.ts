import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { lastSaid } from '../../../../../kernel/secret/said.ts';
import { installing, plugins } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { rootOf } from '../../../__tests__/plugin/sudo.adapter.ts';
import { command } from '../../../internal/application/authorizing.ts';

// value: a plugin whose one step is a script run by its name.
function scripted(run: string): string {
    return `kind: plugin\nsummary: 'A script.'\napp:\n    install:\n        script:\n            - run: ${run}\n              installed-if: { path: ~/.${run} }\n`;
}

describe('said', () => {
    afterEach(settled);

    test('the last five lines are told, with no blank line and each control letter by its code', () => {
        // Given - more lines than are told, a color, a title of a terminal and a line written over
        const errors = `one\ntwo\n\nthree\nfour\r\n\u001B[31mfive\u001B[0m\nsix\rseven\u0007\n`;

        // Then - the last five are left, inert
        expect(lastSaid(errors)).toBe(
            String.raw`three; four; \u{1b}[31mfive\u{1b}[0m; six; seven\u{7}`,
        );
    });

    test('a long answer keeps its end within 600 letters', () => {
        // Given - a line of a megabyte, and one past the bound
        const long = `${'a'.repeat(1_000_000)}\n${'b'.repeat(700)}end`;

        // Then - the end is kept
        const said = lastSaid(long);
        expect([
            Array.from(said).length,
            said.startsWith('…'),
            said.endsWith('bend'),
        ]).toStrictEqual([600, true, true]);
    });

    test('a secret, a trace of the shell and the words it could not read are not told', () => {
        // Given - what `set -x` and a syntax error say of the body, and a token
        const errors = [
            '+ curl https://body.example',
            "bash: line 2: `if [ body; then'",
            `Authorization: Bearer ${'k3'.repeat(20)}`,
            'tool: move it aside',
        ].join('\n');

        // Then - the script's own line is left, the token is not
        const said = lastSaid(errors);
        expect(said).toEndWith('tool: move it aside');
        expect(said).not.toContain('body');
        expect(said).not.toContain('k3k3');
    });

    test('a line the script wrote is told though it starts as a trace does', () => {
        // Given - a script that writes such a line, and the trace of a command
        const script = 'echo "+ added $tool, then failed" >&2; false';
        const errors = '+ curl https://body.example\n+ added jq, then failed\n';

        // Then - its own line is left
        expect(lastSaid(errors, script)).toBe('+ added jq, then failed');
    });

    test('the sentence of the script stays before the last lines of a tool', () => {
        // Given - a sentence, then seven lines, or one long line
        const script = 'echo "tool: move $file aside" >&2; cleanup';
        const sentence = 'tool: move /x aside';
        const noise = Array.from({ length: 7 }, (_, at) => `noise ${String(at)}`);

        // Then - it comes first, and the end of the rest after it
        expect(lastSaid([sentence, ...noise].join('\n'), script)).toBe(
            `${sentence}; noise 3; noise 4; noise 5; noise 6`,
        );
        const long = lastSaid([sentence, 'n'.repeat(900)].join('\n'), script);
        expect([Array.from(long).length, long.startsWith(`${sentence}; …n`)]).toStrictEqual([
            600,
            true,
        ]);
    });

    // value: a trace that carries a value over two lines, under the shell's own mark or the script's.
    test.each([
        ['quoted', 'set -x', "+ KEY='one\ntwo'\n+ false"],
        ['bare', 'set -x', '+ KEY=one\ntwo\n+ false'],
        ['given to a command', 'set -x', "+ send 'one\ntwo\nthree'\n+ false"],
        ["under the script's mark", "PS4='>> '; set -x", ">> KEY='one\ntwo'\n>>> false"],
        [
            'under a mark that names its place',
            "PS4='at $LINENO: '; set -x",
            'at 3: KEY=one\ntwo\nat 4: false',
        ],
        ['under a mark that cannot be read', 'PS4=$(mark); set -x', '% KEY=one\ntwo\n% false'],
    ])('no line of a traced value is told: %s', (_how, script, traced) => {
        // Given - the trace, around the sentence the script wrote
        const told = lastSaid(
            `${traced}\ntool: move it aside\n${traced}`,
            `${script}\necho 'tool: move it aside' >&2`,
        );

        // Then - the sentence alone is left
        expect(told).toBe('tool: move it aside');
    });

    test('a script that fails as root in a guest tells its errors the same way', async () => {
        // Given - a script whose plugin asks for root, and a guest that hands both streams
        const climbing = new Map([
            [
                '@fleet/rooted',
                "kind: plugin\nsummary: 'As root.'\napp:\n    sudo: true\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n",
            ],
        ]);
        const dev = inWorld('linux', { beside: climbing, store: false });
        const asked: string[] = [];
        dev.scripts.set('install-it', () => ({
            errors: 'rooted: move /opt/it aside\n',
            exit: 4,
            output: 'HOME=/root\n',
        }));
        const context = recording(given(background()), 'plugins.install');
        const keyOf = dev.part.keys?.find((one) => one.name === 'plugins');
        const plan = await keyOf?.prepare?.(context, dev, '["@fleet/rooted"]', []);

        // When - it is carried, its one admin step through root
        const port = await rootOf(context, dev);
        const admin = await port.authorize(
            context,
            (plan?.steps ?? []).map((step) => ({
                command: command(step),
                does: step.does(),
            })),
        );
        const [, failed] = (await plan?.carry?.(context, async (rooted, step) => {
            asked.push(step.does());
            return await admin.run(rooted, command(step));
        })) ?? [[], undefined];

        // Then - its own words, never its output
        expect(asked).toHaveLength(1);
        expect(failed?.message).toEndWith('exit 4: rooted: move /opt/it aside');
        expect(recordedOutput(context)).toBe('rooted: move /opt/it aside');
    });

    test('a failed script tells its errors in the answer and in the journal, never its output or its body', async () => {
        // Given - a script that prints on both streams and fails
        const dev = inWorld('linux', { beside: plugins, store: false });
        dev.scripts.set('install-it', () => ({
            errors: 'script: move ~/.it aside\n',
            exit: 3,
            output: 'HOME=/home/dev\n',
        }));
        const context = recording(given(background()), 'plugins.install');
        const keyOf = dev.part.keys?.find((one) => one.name === 'plugins');
        const plan = await keyOf?.prepare?.(context, dev, '["script"]', []);

        // When - the plan is carried
        const [, failed] = (await plan?.carry?.(context, async () => {
            throw new Error('no admin step');
        })) ?? [[], undefined];

        // Then - both say the same words
        expect(failed?.message).toBe(
            'plugins.step-failed: script: run the install script of script: exit 3: script: move ~/.it aside',
        );
        expect(recordedOutput(context)).toBe('script: move ~/.it aside');
        const told = await dev.command(...installing('script'));
        expect(told).toStrictEqual([1, '', failed?.message ?? '']);
    });

    // invariant: the trace of a script starts with the mark it gave itself, which is read in the text on its input.
    test('a script that traces itself under its own mark tells its sentence and no line of the trace', async () => {
        // Given - a script that names the mark of its trace, and fails
        const run = 'PS4="mark"; set -x; false';
        const beside = new Map([
            ['traced', scripted('traced').replace('run: traced', `run: '${run}'`)],
        ]);
        const dev = inWorld('linux', { beside, store: false });
        dev.scripts.set(run, () => ({
            errors: 'mark echo planted\ntraced: it failed\n',
            exit: 3,
            output: '',
        }));

        // When - it is installed
        const told = await dev.command(...installing('traced'));

        // Then - its sentence is told alone
        expect(told[2]).toEndWith('exit 3: traced: it failed');
    });

    test('a plan that stops names the plugins after it that no step was run for', async () => {
        // Given - two scripts, the first of which fails
        const beside = new Map([
            ['one', scripted('install-one')],
            ['two', scripted('install-two')],
        ]);
        const dev = inWorld('linux', { beside, store: false });
        dev.scripts.set('install-one', () => ({ errors: '', exit: 3, output: '' }));
        const context = recording(given(background()), 'plugins.install');
        const keyOf = dev.part.keys?.find((one) => one.name === 'plugins');
        const plan = await keyOf?.prepare?.(context, dev, '["one","two"]', []);

        // When - the plan is carried
        const [, failed] = (await plan?.carry?.(context, async () => {
            throw new Error('no admin step');
        })) ?? [[], undefined];

        // Then - it says which failed and which was never tried
        expect(failed?.message).toBe(
            'plugins.step-failed: one: run the install script of one (exit 3); not tried: two',
        );
    });
});
