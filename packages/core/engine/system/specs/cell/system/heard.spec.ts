import { heardAsItSaid } from '../../../__tests__/environment/system.ts';
import { integration } from '../cell.specification.ts';

describe('heard', () => {
    test('what a program says on its output is told to its hearer while it still runs, before it ends', async () => {
        // Given - a program that says a percent, then says a second only once its hearer heard the first, run in a cell
        const result = await integration.call(async ({ cell }) => await heardAsItSaid(cell));

        // Then - the hearer heard the first while the program ran, so it said the second; the answer is whole
        expect(result.value).toStrictEqual(['1%\n2%\n', '1%\n2%\n']);
    }, 30_000);
});
