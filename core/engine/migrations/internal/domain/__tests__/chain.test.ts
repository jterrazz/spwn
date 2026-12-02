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
import type { Described } from '../../../../../kernel/schema/schema.ts';
import type { Step } from '../../../../memory/contract/memory.ts';
import { owed as owes } from '../../../contract/migrations.ts';
import { owed } from '../chain.ts';

// value: a print for the domain's proofs, the shape as text; the oracle's print is the composition's to prove.
function print(document: Described): string {
    return JSON.stringify(document.describe());
}

const says = required(string(), 'what it says', label);
const since = optional(string(), 'since when', label);

const probe = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, since }),
});

const moved = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, from: since }),
});

// value: what the check answered on a chain: nothing, or the code and the subject of its refusal.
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

function step(number: number, shapes: Readonly<Record<string, string>>): Step {
    return { change: () => undefined, number, says: 'keeps probes', shapes };
}

describe('chain', () => {
    test('testAKeptStoreWithNoStepIsRefused', () => {
        // Given - a kept store no step names
        const store = declare('probe.kept', kept, probe);

        // When - the chain is checked
        const refused = refusal(() => {
            owed([store], [], print);
        });

        // Then - it is refused, named
        expect(refused).toStartWith(`${owes.code}: probe.kept: kept, and no step names it`);
    });

    test('testAKeptStoreWhoseShapeMovedSinceItsStepIsRefused', () => {
        // Given - a kept store named by a step with the print of its shape, and the same store whose shape moved
        const before = declare('probe.kept', kept, probe);
        const after = declare('probe.kept', kept, moved);
        const chain = [step(1, { 'probe.kept': print(before.document) })];

        // When - the chain is checked against each
        const named = refusal(() => {
            owed([before], chain, print);
        });
        const refused = refusal(() => {
            owed([after], chain, print);
        });

        // Then - the store as named passes, and the moved one is refused
        expect(named).toBe('');
        expect(refused).toContain('the last step that names it says');
    });

    test('testAStoreTheProgramFillsAgainOwesNoStep', () => {
        // Given - a store the program fills again, which no step names
        const store = declare('probe.seen', refillable, probe);

        // When - the chain is checked
        const refused = refusal(() => {
            owed([store], [], print);
        });

        // Then - it owes no step
        expect(refused).toBe('');
    });

    test('testTheStepsAreNumberedFromOneWithNoGap', () => {
        // Given - a chain numbered 1 then 3
        const chain = [step(1, {}), step(3, {})];

        // When - the chain is checked
        const refused = refusal(() => {
            owed([], chain, print);
        });

        // Then - it is refused at the gap
        expect(refused).toBe(`${owes.code}: step 3 is not numbered 2`);
    });
});
