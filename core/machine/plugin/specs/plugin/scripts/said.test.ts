import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { lastSaid } from '../../../internal/domain/said.ts';
import { installing, plugins } from '../__setup__/bench.ts';
import { inWorld } from '../__setup__/store.ts';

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
});
