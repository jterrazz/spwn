import { describe, expect, test } from 'vitest';

import { repairOf } from '../repair.ts';

const REMOVE =
    'spwn-next plugins remove @spwn/browser-sandbox --on tour-book --confirm "@spwn/browser-sandbox"';

describe('repair', () => {
    test('what to do first stands apart from what is left if that is not enough', () => {
        // Given - the repair of a job, with a command in its second sentence
        const text = `Apply the job again. If the browser stays broken, on the Mac run \`${REMOVE}\`, then apply the job again.`;

        // Then - one short sentence, then the command between the words around it, nothing lost
        expect(repairOf(text)).toStrictEqual({
            first: [{ said: 'Apply the job again.' }],
            rest: [
                { run: REMOVE, said: 'If the browser stays broken, on the Mac run' },
                { said: 'Then apply the job again.' },
            ],
        });
    });

    test('a command in the first sentence comes with it, and a dot inside it ends nothing', () => {
        // Given - a repair that starts with a command, and one whose command holds dots
        const text = 'In the machine run `claude auth login`. On the Mac run `open ./a. b`.';

        // Then - each command is whole
        expect(repairOf(text)).toStrictEqual({
            first: [{ run: 'claude auth login', said: 'In the machine run' }],
            rest: [{ run: 'open ./a. b', said: 'On the Mac run' }],
        });
    });

    test('a quoted word is a name and no command, nor are empty marks', () => {
        // Given - a repair that names a setting, and one that quotes nothing
        const text = 'Write `editor` in your preferences file``.';

        // Then - plain words, with nothing to run
        expect(repairOf(text)).toStrictEqual({
            first: [{ said: 'Write editor in your preferences file.' }],
            rest: [],
        });
    });

    test('a text whose backticks do not pair is said as it is', () => {
        // Given - one backtick alone
        const text = 'Run `this. Then that.';

        // Then - nothing is taken for a command
        expect(repairOf(text)).toStrictEqual({ first: [{ said: text }], rest: [] });
    });
});
