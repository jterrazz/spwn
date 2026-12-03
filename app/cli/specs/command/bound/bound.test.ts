import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { bound } from '../../../application/command/bound.ts';
import { Run } from '../../../application/command/run.ts';
import { Json } from '../../../infrastructure/outbound/data/json.ts';
import { echo, Written } from '../__setup__/run.ts';

// value: the words that name a call: a call of the engine stands alone, any other is its noun then its verb.
function wordsOf(call: string): readonly string[] {
    return call.startsWith('engine.') ? [call.slice('engine.'.length)] : call.split('.');
}

describe('bound', () => {
    // invariant: the calls the port counts as bound by the command line alone (plan amendment 100) are four, and each
    // is answered by the command line and asked of no engine: a name added to the list that the command line does not
    // bind reaches the engine, and is red here.
    test('every call the command line lists as bound is answered by it and asked of no engine', async () => {
        // Given - an engine that keeps every command it is asked, and each bound call typed by its words
        const asked: string[][] = [];
        for (const call of bound) {
            const data = new Json(new Written());
            const run = new Run({ data, drawn: data, engine: echo(asked), name: 'spwn-next' });
            await run.do(background(), wordsOf(call));
        }

        // Then - the list is the four calls, and none of them reached the engine
        expect([bound.length, asked]).toStrictEqual([4, []]);
    });
});
