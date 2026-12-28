import { saidNearItsSize } from '../../../__tests__/environment/system.ts';
import { integration } from '../contract.specification.ts';

const mebibyte = 1_048_576;

describe('bounded', () => {
    test('what a program says is held near its size, never several copies of it', async () => {
        // Given - a program that says 60 MiB under a bound of 64 MiB, run on the Mac
        const result = await integration.call(async ({ vm }) => await saidNearItsSize(vm));

        // Then - all of it was kept, and the engine grew by less than twice what was said
        expect(result.value).toStrictEqual([60 * mebibyte, true]);
    }, 30_000);
});
