import type { Context } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';
import { lstatSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, scratch } from '../../../__tests__/storage/homes.ts';
import { Images } from '../../../__tests__/storage/images.adapter.ts';
import { context, said } from '../../../__tests__/storage/said.ts';
import type { Images as Gateway } from '../../../internal/application/gateway/images.ts';
import { Host } from '../../../internal/infrastructure/local/folder.ts';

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

    test('a link in the folder of images to a folder outside it is sized as the link, and never walked', async () => {
        // Given - a folder of one image of 1,000 bytes and a link to a folder outside it that holds 50,000
        const [host, folder] = onDisk(1000);
        const outside = join(scratch(), 'outside');
        mkdirSync(outside);
        writeFileSync(join(outside, 'big'), new Uint8Array(50_000));
        symlinkSync(outside, join(folder, 'away'));

        // When - the folder is sized
        const kept = await host.kept(context, folder);

        // Then - the image and the link itself are counted, and nothing the link leads to
        expect(kept).toBe(1000 + lstatSync(join(folder, 'away')).size);
    });

    test('a link in the folder of images back to the folder itself is sized as the link, and the walk ends', async () => {
        // Given - a folder of one image of 1,000 bytes and a link to the folder itself
        const [host, folder] = onDisk(1000);
        symlinkSync(folder, join(folder, 'again'));

        // When - the folder is sized
        const kept = await host.kept(context, folder);

        // Then - the image and the link are counted once each
        expect(kept).toBe(1000 + lstatSync(join(folder, 'again')).size);
    });

    test('a file named as the folder of images is sized as itself', async () => {
        // Given - a file of 700 bytes where the folder of images is named
        const [host, folder] = onDisk(700);

        // When - the file itself is sized
        const kept = await host.kept(context, join(folder, '0.img'));

        // Then - its size is what is kept
        expect(kept).toBe(700);
    });

    test('a walk of the folder of images stops when the context it is asked in has ended', async () => {
        // Given - a folder of images, and a context already ended
        const [host, folder] = onDisk(300, 700);
        const ended: Context = {
            signal: AbortSignal.abort(new Error('image scan cancelled')),
            values: context.values,
        };

        // When - the folder is sized in it
        const kept = await said(host.kept(ended, folder));

        // Then - the caller receives the cancellation reason instead of a partial count
        expect(kept).toBe('image scan cancelled');
    });
});
