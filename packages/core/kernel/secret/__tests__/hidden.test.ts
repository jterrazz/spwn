import { hidden, withoutSecrets } from '../hidden.ts';

const calls = new Set(['vault.grant']);
const at = '2026-11-30T09:00:00Z';

describe('hidden', () => {
    test('a line that names a secret keeps its time and outcome and says it is hidden, however deep a document holds it', () => {
        // Given - a line of a call that names a secret, held by a list, by a field and alone
        const line = { at, call: 'vault.grant', outcome: 'done', output: 'token', target: 'build' };
        const said = { ...line, output: hidden, target: hidden };

        // When - each is handed to another device
        const told = [[line], { lines: [line] }, { one: { two: [line] } }, line].map((one) =>
            withoutSecrets(one, calls),
        );

        // Then - the line is there with its hidden names, and the one given is as it was
        expect(told).toStrictEqual([[said], { lines: [said] }, { one: { two: [said] } }, said]);
        expect(line.output).toBe('token');
    });

    test('a line that names nothing, a line of another call and a value of its own kind are left as they are', () => {
        // Given - a refusal with no name, an act on a machine, a moment, a text and nothing
        const moment = new Date(at);
        const given = [
            { at, call: 'vault.grant', outcome: 'refused' },
            { at, call: 'machines.stop', outcome: 'done', output: 'stopped', target: 'build' },
            moment,
            'vault.grant',
            null,
            undefined,
        ];

        // Then - each is handed as it was
        expect(withoutSecrets(given, calls)).toStrictEqual(given);
    });
});
