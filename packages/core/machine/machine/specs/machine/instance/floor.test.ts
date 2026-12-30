import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { owned } from '../../../__tests__/machine/owned.ts';
import type { Order } from '../../../internal/domain/machine.ts';

const context = background();

const ordered = (disk: number): Order => ({
    ephemeral: false,
    id: 'dev',
    image: 'macos-xcode',
    mounts: [],
    name: 'dev',
    network: 'nat',
    size: { cpus: 0, disk, memory: 0 },
});

async function said(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return from(error).message;
    }
}

const small = (asked: number): string =>
    `machine.small-disk: dev: ${String(asked)}G asked, 256G at least`;

describe('floor', () => {
    // invariant: one floor is said, the first time, by a preview and by a create, whether this Mac holds the image or
    // is still to fetch it: a disk under it never leads to another refusal.
    test.each([
        ['this Mac holds', [{ disk: 140, name: 'macos-xcode' }]],
        ['is still to be fetched', []],
    ])('a macOS machine whose image %s is told 256G at once', async (_held, guests) => {
        // Given - an image of macOS whose own disk is 140G
        const technology = new Technology(...guests);
        if (guests.length > 0) {
            technology.mac('macos-xcode');
        }
        const host = owned(technology, inProcess());
        host.locks = async () => await Promise.resolve(true);

        // When - a disk under the image's, then the image's own, are previewed and asked
        const refused: string[] = [];
        for (const disk of [128, 140]) {
            const order = ordered(disk);
            const previewed = await said(host.previewCreate(context, order));
            const created = await said(host.create(context, order));
            refused.push(previewed, created);
        }

        // Then - each names the one floor, and nothing was made
        expect(refused).toStrictEqual([small(128), small(128), small(140), small(140)]);
        expect([technology.asked(), await host.machines(context)]).toStrictEqual([[], []]);
    });
});
