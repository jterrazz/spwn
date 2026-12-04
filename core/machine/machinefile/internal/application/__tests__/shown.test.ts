import { writes } from '../../../../../kernel/step/step.ts';
import { digest } from '../shown.ts';

describe('shown', () => {
    test('two plans whose commands differ only in where a word ends never share a digest', () => {
        // Given - `say a b` as three words, and `say "a b"` as two, the second word holding the space
        const three = writes('say it', ['say', 'a', 'b']);
        const two = writes('say it', ['say', 'a b']);

        // When - each plan of one step is digested
        const digests = [three, two].map((step) =>
            digest('dev', 'first.yaml', [{ key: 'greeting', removes: false, step }], 'plan'),
        );

        // Then - the digests differ, so a plan approved as one never applies as the other (plan amendments 38, 127)
        expect(new Set(digests).size).toBe(2);
    });

    test('a plan and an update of the same steps never share a digest', () => {
        // Given - one step
        const steps = [{ key: 'greeting', removes: false, step: writes('say it', ['say', 'a']) }];

        // When - it is digested as a plan, then as an update
        const digests = [
            digest('dev', 'first.yaml', steps, 'plan'),
            digest('dev', 'first.yaml', steps, 'update'),
        ];

        // Then - the two differ
        expect(new Set(digests).size).toBe(2);
    });
});
