import { settled } from '@spwn/test/double';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Images as Gateway } from '../../../internal/application/gateway/images.ts';
import { Host } from '../../../internal/infrastructure/local/folder.ts';
import { cleared, scratch } from '../__setup__/homes.ts';
import { Images } from '../__setup__/images.adapter.ts';
import { context } from '../__setup__/said.ts';

// invariant: every adapter of Images passes this suite, the fake included. open answers a place and the folder of it
// that keeps exactly the images it is given, each by its size in bytes: a folder that is not there yet keeps zero,
// and what is kept is the sum of the images.
async function imagesKept(
    open: (...sizes: readonly number[]) => readonly [Gateway, string],
): Promise<readonly number[]> {
    const [none, empty] = open();
    const [some, folder] = open(300, 700, 24);
    return [await none.kept(context, empty), await some.kept(context, folder)];
}

// value: a place held in memory whose one folder keeps the images it is given.
function inMemory(...sizes: readonly number[]): readonly [Images, string] {
    return [new Images({ folders: { images: sizes } }), 'images'];
}

// value: a folder of the proof that keeps one file of each size it is given, read by the host's adapter.
function onDisk(...sizes: readonly number[]): readonly [Host, string] {
    const folder = join(scratch(), 'images');
    for (const [at, size] of sizes.entries()) {
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, `${String(at)}.img`), new Uint8Array(size));
    }
    return [new Host(), folder];
}

describe('gateways', () => {
    afterEach(settled);

    afterAll(cleared);

    test('testTheFakeKeepsImages: the place held in memory passes the suite every adapter of Images passes', async () => {
        // Given - a place held in memory whose one folder keeps the images it is given

        // Then - a folder that is not there yet keeps zero, and what is kept is the sum of the images
        const kept = await imagesKept(inMemory);
        expect(kept).toStrictEqual([0, 1024]);
    });

    test('testTheHostKeepsImages: a folder of this host passes the suite every adapter of Images passes', async () => {
        // Given - a folder of the proof that keeps one file of each size it is given

        // Then - a folder that is not there yet keeps zero, and what is kept is the sum of the images
        const kept = await imagesKept(onDisk);
        expect(kept).toStrictEqual([0, 1024]);
    });
});
