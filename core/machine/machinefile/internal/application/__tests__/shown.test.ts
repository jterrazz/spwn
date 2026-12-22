import { machineOf } from '../../../../../extension/__tests__/__setup__/machine.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { planChanged } from '../../../contract/modes.ts';
import { digest, foretold } from '../shown.ts';

const dev = { machine: machineOf(), file: 'first.yaml' };

// value: the shared source `fleet` read at one commit.
function at(commit: string): readonly { source: string; commit: string }[] {
    return [{ source: 'fleet', commit }];
}

function refusedMode(work: () => void): Mode | undefined {
    try {
        work();
    } catch (error) {
        return held(error)?.mode;
    }
    return undefined;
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

    test('a step whose private input changed is another plan, and one read before the engine started is to be read again', () => {
        // Given - one step with two inputs, and with none
        const plain = writes('fetch it', ['curl', '-K', '-']);
        const given = ['one', 'two'].map((said) => plain.given(hold('', Buffer.from(said))));
        const digests = [plain, ...given].map((step) =>
            digest(dev, [{ key: 'plugins', removes: false, step }], 'plan'),
        );

        // When - a digest no engine of now gave is refused, over the step with an input and the one with none
        const told = [plain, given[0]].map((step) => {
            const keys = [
                { held: false, key: 'plugins', removes: [], steps: step ? [step] : [], wanted: '' },
            ];
            return refusedMode(() => {
                foretold(
                    machineOf(),
                    { file: 'first.yaml', keys, pins: [] },
                    '0123456789abcdef',
                    'plan',
                );
            });
        });

        // Then - three plans, one code, and only the plan with no input says that something changed
        expect(new Set(digests).size).toBe(3);
        expect(told.map((mode) => mode?.code)).toStrictEqual([planChanged.code, planChanged.code]);
        expect(told.map((mode) => mode?.when === planChanged.when)).toStrictEqual([true, false]);
        expect(told[1]?.when).toContain('read the plan again');
    });
});
