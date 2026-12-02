import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { declare, kept, refillable } from '../../../../../kernel/record/record.ts';
import {
    Document,
    label,
    object,
    optional,
    required,
    string,
} from '../../../../../kernel/schema/schema.ts';
import { print } from '../../../composition.ts';
import { owed as owes } from '../../../contract/migrations.ts';
import { owed } from '../chain.ts';

function described(says: string, since: string): Document<unknown> {
    return new Document({
        address: 'docs/reference/probe.md',
        kind: 'probe',
        root: object('a probe', 'one thing it says', {
            [says]: required(string(), 'what it says', label),
            [since]: optional(string(), 'since when', label),
        }),
    }) as Document<unknown>;
}

// value: what the check answered: nothing, or the code and the subject of its refusal.
function refusal(act: () => void): string {
    try {
        act();
    } catch (error) {
        const declared = failure(error);
        return declared === undefined
            ? `not a failure: ${String(error)}`
            : `${declared.mode.code}: ${declared.subject}`;
    }
    return '';
}

const step = { change: (): void => undefined, says: 'keeps probes' };

describe('chain', () => {
    test('testAKeptStoreWithNoStepIsRefused', () => {
        // Given - a kept store no step names
        const store = declare('probe.kept', kept, described('says', 'since'));

        // Then - it is refused, named
        expect(refusal(() => owed([store], [], print))).toStartWith(
            `${owes.code}: probe.kept: kept, and no step names it`,
        );
    });

    test('testAKeptStoreWhoseShapeMovedSinceItsStepIsRefused', () => {
        // Given - a kept store named by a step with the print of its shape, and the same store whose shape moved
        const before = declare('probe.kept', kept, described('says', 'since'));
        const moved = declare('probe.kept', kept, described('says', 'from'));
        const chain = [{ ...step, number: 1, shapes: { 'probe.kept': print(before.document) } }];

        // Then - the store as named passes, and the moved one is refused
        expect(refusal(() => owed([before], chain, print))).toBe('');
        expect(refusal(() => owed([moved], chain, print))).toContain(
            'the last step that names it says',
        );
    });

    test('testAStoreTheProgramFillsAgainOwesNoStep', () => {
        // Given - a store the program fills again, which no step names
        const store = declare('probe.seen', refillable, described('says', 'since'));

        // Then - it owes no step
        expect(refusal(() => owed([store], [], print))).toBe('');
    });

    test('testTheStepsAreNumberedFromOneWithNoGap', () => {
        // Given - a chain numbered 1 then 3
        const chain = [
            { ...step, number: 1, shapes: {} },
            { ...step, number: 3, shapes: {} },
        ];

        // Then - it is refused at the gap
        expect(refusal(() => owed([], chain, print))).toBe(`${owes.code}: step 3 is not numbered 2`);
    });
});
