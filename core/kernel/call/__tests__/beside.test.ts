import { background } from '../../confirmation/context.ts';
import { besideOf, besideOn } from '../beside.ts';

describe('beside', () => {
    test('a long part runs through what the context was handed, and as it comes when it was handed nothing', async () => {
        // Given - a context handed what lends around a part, and a bare one
        const said: string[] = [];
        const lending = besideOn(background(), async (work) => {
            said.push('lent');
            const ended = await work();
            said.push('taken back');
            return ended;
        });
        const part = async (): Promise<string> => {
            said.push('part');
            return await Promise.resolve('done');
        };

        // When - the part runs in each
        const ends = [await besideOf(lending)(part), await besideOf(background())(part)];

        // Then - the first ran between the two halves, the second alone
        expect([ends, said]).toStrictEqual([
            ['done', 'done'],
            ['lent', 'part', 'taken back', 'part'],
        ]);
    });
});
