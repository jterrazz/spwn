import { button, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Image, Storage } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module } from '../../storage/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const MAC = 'mac-mini';
const LINUX = 'domekitchen-linux';

const image = (size: Image['size'], volume?: string): Image => ({
    name: typeof size === 'number' ? `image-${size}` : 'unsized',
    size,
    state: 'here',
    system: 'macos',
    usedBy: [],
    ...(volume === undefined ? {} : { volume }),
});

// value: the Storage tab of a place over what the engine serves, once its disk is drawn.
async function draw(value: Storage, images: readonly Image[], place = MAC) {
    const { Tab } = module;
    const fleet: Fleet = {
        ...fixture('unserved'),
        images: (told) => {
            told({ at: 0, kept: false, kind: 'read', value: images });
            return () => undefined;
        },
        storage: () => (told) => {
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    return await component.render(
        drawn(<Tab machine={place} />, fleet, heard()),
        async (visitor) => {
            await visitor.see(heading('What its disk holds'));
        },
    );
}

// value: a disk of 100 GB, of which so many are used.
const at = (used: number): Storage => ({
    free: 100 - used,
    parts: [],
    rest: { name: 'Used', size: used },
    total: 100,
});

const disk: Storage = {
    free: 94,
    parts: [],
    rest: { name: 'Used', size: 400 },
    total: 494,
    volume: '/dev/disk3s5',
};

describe('storage', () => {
    test('images on the disk are a part of its bar, taken out of the rest, and the total is the same', async () => {
        // Given - 58 GB of images on the disk that is read, and one nobody sized
        const images = [image(50, '/dev/disk3s5'), image(8, '/dev/disk3s5'), image(UNSERVED)];

        // When - the Mac is drawn, then a machine, whose disk holds none of them
        const [mac, machine] = [await draw(disk, images), await draw(disk, images, LINUX)];

        // Then - 58 and 342 make the 400 used of the same 494, and the unsized one is said, never 0
        expect(mac.content.text).toMatch(
            /494\sGB in all[\s\S]*System images\s*58\sGB\s*Everything else\s*342\sGB\s*Free\s*94\sGB[\s\S]*1 more System image could not be sized\./u,
        );
        expect(machine.content.text).toMatch(/Used\s*400\sGB/u);
        expect(machine.content.text).not.toContain('System image');
    });

    test('what an unfinished build left is not said to be an image that could not be sized', async () => {
        // Given - an image of 50 GB, and what an interrupted build left, which the engine never sizes
        const left: Image = { ...image(UNSERVED), name: 'build-dev', state: 'interrupted' };
        const result = await draw(disk, [image(50, '/dev/disk3s5'), left]);

        // Then - the image is counted, and nothing is said of a size
        expect(result.content.text).toMatch(/System images\s*50\sGB/u);
        expect(result.content.text).not.toContain('could not be sized');
    });

    test('images that are elsewhere, or that no read places, are a line of their own that says so', async () => {
        // Given - images on another disk, then on none that is named
        const [other, unsaid] = [
            await draw(disk, [image(58, '/dev/disk7s1')]),
            await draw(disk, [image(58)]),
        ];

        // Then - the bar is as it was, and each line says whether it is counted
        const line = /Used\s*400\sGB[\s\S]*System images[\s\S]*58\sGB/u;
        expect(other.content.text).toMatch(line);
        expect(unsaid.content.text).toMatch(line);
        expect(other.content.text).toContain('On another disk, not counted above.');
        expect(unsaid.content.text).toContain('May already be counted above.');
    });

    test('images that say more than the rest of their own disk stay out of its bar', async () => {
        // Given - images that share blocks: 450 GB said of the 400 used
        const result = await draw(disk, [image(450, '/dev/disk3s5')]);

        // Then - the bar is as it was, and their line says what counts them
        expect(result.content.text).toMatch(
            /Used\s*400\sGB[\s\S]*Already counted in Used above\.\s*450\sGB/u,
        );
    });

    test.each([
        ['one source', ['ghcr.io/base@sha256:1', 'ghcr.io/base@sha256:1'], true],
        ['one made from the other', ['ghcr.io/base@sha256:1', 'image-50'], true],
        ['two sources', ['ghcr.io/base@sha256:1', 'ghcr.io/base@sha256:2'], false],
    ])('images of %s are said shared only when they are', async (_, sources, shared) => {
        // Given - two images on the disk that is read, 58 GB counted each on its own
        const images = [50, 8].map((size, one) => ({
            ...image(size, '/dev/disk3s5'),
            source: sources[one] ?? '',
        }));

        // When - the Mac is drawn
        const result = await draw(disk, images);
        const { text } = result.content;

        // Then - a sum that counts a base twice is no part of the bar, and is said to be the most they take
        expect(text.includes('Some share a base, counted in each.')).toBe(shared);
        expect(/up to 58\sGB/u.test(text)).toBe(shared);
        expect(/Everything else\s*342\sGB/u.test(text)).toBe(!shared);
    });

    test('what the fetched images take is said apart from what a free gives back, used or not', async () => {
        // Given - 35.4 GB fetched, all in use, then one nobody sized
        const all = await draw({ ...disk, fetches: { frees: 0, size: 35.4 } }, []);
        const none = await draw({ ...disk, fetches: { size: 0, unsized: 1 } }, []);
        const plain = await draw(disk, []);

        // Then - the size is there with nothing to free, and the unsized one is said, never 0
        expect(all.content.text).toMatch(
            /Fetched images[\s\S]*None can be freed now\.\s*35\.4\sGB/u,
        );
        expect(none.content.text).toContain('1 more image could not be sized.');
        expect(none.content.text).not.toMatch(/\b0\sGB|can be freed/u);
        expect(plain.content.text).not.toContain('Fetched images');
    });

    test('images nobody sized are absent, never 0', async () => {
        // Given - an image that was not sized
        const result = await draw(disk, [image(UNSERVED)]);

        // Then - nothing is said of them
        expect(result.content.text).not.toMatch(/System image|\b0\sGB/u);
    });

    test('a disk is amber with one sentence from 85% used, as on the overview', async () => {
        // Given - the same disk at 84% and at 85%
        // When - each is drawn
        const [below, full] = [await draw(at(84), []), await draw(at(85), [])];

        // Then - only the second is amber
        expect(below.html.text).not.toContain('data-tone="warn"');
        expect(below.content.text).not.toContain('% used');
        expect(full.html.text).toContain('data-tone="warn"');
        expect(full.content.text).toContain('85% used');
    });

    test.each([MAC, LINUX])(
        'a cache folder of %s with no size is named with why, and the total says it lacks it',
        async (place) => {
            // Given - a disk with one folder that could not be read and one too slow to size, then with a sized one too
            const unsized = [
                { name: 'Library/Developer/Xcode/DerivedData' },
                { name: '.cache', slow: true as const },
            ];
            const sized = { ...disk, rebuilt: [{ name: 'npm cache', size: 3 }], unsized };

            // When - each is drawn, then the disk with every folder sized
            const [alone, beside, whole] = [
                await draw({ ...disk, unsized }, [], place),
                await draw(sized, [], place),
                await draw(disk, [], place),
            ];

            // Then - each folder has its row, the disk says where they are counted, and only a sized one can be freed
            const told =
                /Xcode\/DerivedData\s*Could not be read\s*\.cache\s*Took too long to size/u;
            const counted = '2 cache folders could not be sized, so counted in Used.';
            const texts = [alone, beside, whole].map((one) => one.content.text);
            expect(texts.map((text) => [told.test(text), text.includes(counted)])).toStrictEqual([
                [true, true],
                [true, true],
                [false, false],
            ]);
            expect(alone.content.text).not.toContain('Free space…');
            expect(beside.content.text.includes('Free space…')).toBe(place === LINUX);
            expect(whole.content.text).not.toMatch(/could not be sized|Could not be read/u);
        },
    );

    test('why a folder left behind cannot be moved draws its command apart, with its Copy', async () => {
        // Given - a folder the engine refuses to move, with the command that frees it
        const why = 'It is in use: run `spwn machines stop dev`, then read again.';
        const fleet: Fleet = {
            ...fixture('unserved'),
            left: () => (told) => {
                told({ at: 0, kept: false, kind: 'read', value: { plugin: 'npm', why } });
                return () => undefined;
            },
            storage: () => (told) => {
                told({ at: 0, kept: false, kind: 'read', value: disk });
                return () => undefined;
            },
        };
        const { Tab } = module;

        // When - the tab is drawn
        const full = await component.render(
            drawn(<Tab machine={MAC} />, fleet, heard()),
            async (visitor) => {
                await visitor.see(heading('What a tool left behind'));
                await visitor.see(button('Copy the command'));
            },
        );

        // Then - the command is whole, and no mark of the engine's is left on the page
        expect(full.content.text).toContain('spwn machines stop dev');
        expect(full.content.text).not.toContain('`');
    });
});
