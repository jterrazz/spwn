import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { CHOICES } from '../../../../application/gateway/shell.ts';
import { choices, chosenOf } from '../chosen.ts';

describe('chosen', () => {
    test('the choices are read whole, each by its name, or not at all', () => {
        // Given - an answer of the process, one that lacks a choice, one of another kind, and none
        const whole = { 'act-ended': false, 'menu-bar': true, need: true };
        const answers = [whole, { 'menu-bar': true, need: true }, { ...whole, need: 'on' }, null];

        // Then - the first is read, and nothing is made up for the others
        expect(answers.map((said) => chosenOf(said))).toStrictEqual([
            whole,
            undefined,
            undefined,
            undefined,
        ]);
    });

    test('with no process, nothing is read and nothing is kept', async () => {
        // Given - no process of the desktop

        // When - the choices are read and one is set
        const said = [await choices.read(), await choices.choose('need', false)];

        // Then - neither is made up
        expect(said).toStrictEqual([undefined, undefined]);
    });

    test('the process answers a field for each choice of the window', () => {
        // Given - the document of the process
        const native = readFileSync(
            new URL('../../../../../native/src/chosen.rs', import.meta.url),
            'utf8',
        );
        const fields = [...native.matchAll(/pub (?<field>[a-z_]+): bool/gu)].map((one) =>
            one.groups?.field?.replaceAll('_', '-'),
        );

        // Then - they are the choices, in their order
        expect(fields).toStrictEqual([...CHOICES]);
    });
});
