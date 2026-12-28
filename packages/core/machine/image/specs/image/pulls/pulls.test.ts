import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Pulled } from '../../../../hypervisor/contract/pulls.ts';
import { bookOn, older } from '../../../__tests__/image/images.ts';
import { pullsOver } from '../../../internal/infrastructure/own/pulls.ts';

const context = background();

// value: an image Spwn fetched that nothing uses, then the same one once the disk of `dev` shares its blocks.
const alone: Pulled = { folder: '~/kept', guests: [], ours: true, source: older, taken: 5000 };
const shared: Pulled = { ...alone, guests: ['dev'] };

// value: the images fetched over a hypervisor whose first look at them lasts until it is let go, and answers what was
// there when it began; every later look finds the image shared. What was freed, and how often it was looked at.
function looked() {
    const gate = Promise.withResolvers<undefined>();
    const freed: string[] = [];
    let looks = 0;
    const hypervisor: Hypervisor = {
        ...fake(new Technology()),
        pulls: {
            free: async (_context, source) => {
                freed.push(source);
                return await Promise.resolve(true);
            },
            list: async () => {
                looks += 1;
                if (looks > 1) {
                    return [shared];
                }
                await gate.promise;
                return [alone];
            },
        },
    };
    const pulls = pullsOver({
        book: bookOn(inProcess()),
        open: async () => await Promise.resolve(hypervisor),
    });
    return {
        freed,
        go: () => {
            gate.resolve(undefined);
        },
        looks: () => looks,
        pulls,
    };
}

describe('pulls', () => {
    test('two parts of one read share one look at the images fetched', async () => {
        // Given - a look that lasts
        const { go, looks, pulls } = looked();

        // When - all of them and those left are asked together
        const both = Promise.all([pulls.all(context), pulls.list(context)]);
        await Bun.sleep(5);
        go();
        const [all, left] = await both;

        // Then - each found the image, by one look
        expect([all.length, left.length, looks()]).toStrictEqual([1, 1, 1]);
    });

    // invariant: what frees an image judges it by a look of its own: the one of a read under way may be of before a
    // machine shared its disk.
    test('a free looks by itself while a read is looking, and leaves an image a machine shares since', async () => {
        // Given - a read whose look began before dev shared the disk of the image
        const { freed, go, looks, pulls } = looked();
        const reading = pulls.list(context);
        await Bun.sleep(5);

        // When - the image is freed with the context of that read, which ends meanwhile
        const freeing = pulls.free(context, [older]);
        await Bun.sleep(5);
        go();
        const gone = await freeing;
        const read = await reading;

        // Then - the read found it alone, the free looked again and let it stay
        expect([read.map(({ machines }) => machines), looks(), gone, freed]).toStrictEqual([
            [undefined],
            2,
            [],
            [],
        ]);
    });
});
