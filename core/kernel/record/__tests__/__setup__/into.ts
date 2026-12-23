import { held } from '../../record.ts';
import type { Shelf } from '../../record.ts';
import { code, context, every, listed, put, thrown } from './rows.ts';
import type { Seen } from './rows.ts';

// value: one row of a store asked into another, onto a key kept there, then onto one that is free.
export async function rekeyedInto(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'a', 'one');
    await put(shelf, 'probe.one', 'b', 'two');
    await put(shelf, 'probe.two', 'taken', 'three');
    const taking = async (to: string): Promise<void> => {
        await shelf.rekey(context, [
            {
                into: 'probe.two',
                row: (key, document) => [to, document, key === 'a'],
                store: 'probe.one',
            },
        ]);
    };
    const refused = await thrown(async () => {
        await taking('taken');
    });
    const whole = await listed(shelf, 'probe.one');
    await taking('a');
    return {
        got: [code(refused), whole, await every(shelf, ['probe.one', 'probe.two'])],
        want: [held.code, ['a=one', 'b=two'], [['b=two'], ['a=one', 'taken=three']]],
    };
}
