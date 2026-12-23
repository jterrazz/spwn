import { describe, expect, test } from 'vitest';

import { isOlder } from '../../../../../application/fleet/read.ts';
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
            said: 'This Spwn is older and does not give this. Install the latest Spwn to see it.',
        });
        expect(failed).toMatchObject({ kind: 'unread', said: 'the rules are locked' });
        expect(waiting.kind).toBe('waiting');
    });
});
