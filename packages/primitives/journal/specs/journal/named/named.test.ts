import { failed } from '@spwn/core/kernel/failure/failure';
import { from, Mode } from '@spwn/core/kernel/failure/mode';

import { clocked, context } from '../../../__tests__/journal/acts.ts';

const outside = ['machine.start\r', 'machine.\u001B[2Jstart', '../../etc', 'machine.‮start'];

function codeOf(error: unknown): string {
    return from(error).mode.code;
}

describe('named', () => {
    test('a name or a code outside the form of a word is refused as unfit and keeps no row', async () => {
        // Given - names with a CR, an ESC, a path and a right-to-left mark, and a failure coded with each
        const { journal, shelf } = clocked();

        // When - each is kept, as a call's name and as the code of what ended it
        const named: string[] = [];
        const ended: string[] = [];
        for (const word of outside) {
            const mode = new Mode({ code: word, repair: 'none', type: failed, when: 'it failed' });
            named.push(
                await journal
                    .keep(context, word, undefined)
                    .then(() => 'kept')
                    .catch(codeOf),
            );
            ended.push(
                await journal
                    .keep(context, 'machine.start', mode.of('dev'))
                    .then(() => 'kept')
                    .catch(codeOf),
            );
        }
        const rows = await shelf.all(context);

        // Then - every one is unfit, and the memory holds no row
        expect(named).toStrictEqual(outside.map(() => 'record.unfit'));
        expect(ended).toStrictEqual(outside.map(() => 'record.unfit'));
        expect(rows).toStrictEqual([]);
    });

    test('a clock that tells no date makes an act unfit, never a raw RangeError', async () => {
        // Given - a clock that stands at no date
        const { at, journal, shelf } = clocked();
        at(new Date(Number.NaN));

        // When - an act is kept
        const refused = await journal
            .keep(context, 'machine.start', undefined)
            .catch((error: unknown) => error);
        const rows = await shelf.all(context);

        // Then - it is refused as unfit, and nothing is written
        expect(refused).not.toBeInstanceOf(RangeError);
        expect(codeOf(refused)).toBe('record.unfit');
        expect(rows).toStrictEqual([]);
    });
});
