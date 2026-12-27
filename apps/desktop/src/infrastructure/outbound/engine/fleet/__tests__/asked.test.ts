import { describe, expect, test } from 'vitest';

import { isElsewhere, isOlder } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import refusals from '../refusals.generated.json' with { type: 'json' };
import { clock, heard, holding, last, line } from './bench.ts';

const failure = (code: string, when: string) => line({ failure: { code, type: 'refused', when } });

// value: what the rules are read as once the engine said this of them, or before it said anything.
function rulesAfter(said?: ReturnType<typeof line>) {
    const engine = holding();
    const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).rules);
    if (said !== undefined) {
        engine.of('rules.list')[0]?.tell(said);
    }
    return last(reads) ?? { kind: 'waiting' as const };
}

describe('asked', () => {
    test('an engine is older only when it does not know the call', () => {
        // Given - one that does not know it, one that could not read, and one that has not answered
        const older = rulesAfter(failure(refusals.unknownCall, 'the program lists no brick'));
        const failed = rulesAfter(failure('rules.locked', 'the rules are locked'));
        const waiting = rulesAfter();

        // Then - the first alone is said older, the second keeps its words, the third waits
        expect([older, failed, waiting].map((read) => isOlder(read))).toStrictEqual([
            true,
            false,
            false,
        ]);
        expect(older).toMatchObject({
            said: 'This is another version of Spwn. Update it to see this.',
        });
        expect(failed).toMatchObject({ kind: 'unread', said: 'the rules are locked' });
        expect(waiting.kind).toBe('waiting');
    });

    test('an extension that is not for this machine is told apart from one that failed', () => {
        // Given - the engine's own code for it, then a failure whose words say the same
        const elsewhere = rulesAfter(failure(refusals.elsewhere, 'it is not for this machine'));
        const failed = rulesAfter(failure('rules.locked', 'it is not for this machine'));

        // Then - the code decides, never the words
        expect([elsewhere, failed].map((read) => isElsewhere(read))).toStrictEqual([true, false]);
    });

    test.each(refusals.stopped)(
        'a machine that stopped before it answered is no failure, and offers no other try: %s',
        (code) => {
            // Given - the engine's refusal of a stopped machine
            const stopped = rulesAfter(failure(code, 'the machine is stopped'));

            // Then - it is said once, with what to do, and nothing to press
            expect(stopped).toMatchObject({
                elsewhere: true,
                kind: 'unread',
                said: 'This machine is stopped. Start it to see what it holds.',
            });
            expect(stopped).not.toHaveProperty('retry');
        },
    );
});
