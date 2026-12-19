import { writes } from '../../../../../kernel/step/step.ts';
import { digest } from '../shown.ts';

const dev = { machine: 'dev', file: 'first.yaml' };

// value: the shared source `fleet` read at one commit.
function at(commit: string): readonly { source: string; commit: string }[] {
    return [{ source: 'fleet', commit }];
}

describe('shown', () => {
    test('two plans whose commands differ only in where a word ends never share a digest', () => {
        // Given - `say a b` as three words, and `say "a b"` as two, the second word holding the space
        const three = writes('say it', ['say', 'a', 'b']);
        const two = writes('say it', ['say', 'a b']);

        // When - each plan of one step is digested
        const digests = [three, two].map((step) =>
            digest(dev, [{ key: 'greeting', removes: false, step }], 'plan'),
        );

        // Then - the digests differ, so a plan approved as one never applies as the other (plan amendments 38, 127)
        expect(new Set(digests).size).toBe(2);
    });

    test('a plan and an update of the same steps never share a digest', () => {
        // Given - one step
        const steps = [{ key: 'greeting', removes: false, step: writes('say it', ['say', 'a']) }];

        // When - it is digested as a plan, then as an update
        const digests = [digest(dev, steps, 'plan'), digest(dev, steps, 'update')];

        // Then - the two differ
        expect(new Set(digests).size).toBe(2);
    });

    test('a plan of the same steps read at two commits of a shared source never shares a digest', () => {
        // Given - one step, read with no shared source, then at two commits of `fleet`
        const steps = [{ key: 'greeting', removes: false, step: writes('say it', ['say', 'a']) }];

        // When - each is digested
        const digests = [
            digest(dev, steps, 'plan'),
            digest(dev, steps, 'plan', []),
            digest(dev, steps, 'plan', at('a'.repeat(40))),
            digest(dev, steps, 'plan', at('b'.repeat(40))),
        ];

        // Then - none read is the plan of no source, and each commit is its own plan
        expect([digests[0] === digests[1], new Set(digests).size]).toStrictEqual([true, 3]);
    });
});
