import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { file, pressing, preview } from './__setup__/pressing.ts';

const macos =
    "kind: image\nsummary: 'macOS.'\nsystem:\n    os: macos\n    arch: arm64\ncooked: []\n";
const ubuntu =
    "kind: image\nsummary: 'Ubuntu.'\nsystem:\n    os: ubuntu\n    version: '24.04'\n    arch: arm64\ncooked: []\n";
const mac = { arch: 'arm64', distro: 'macos', system: 'macos' };
const assumed = 'the system: the file names none, nor does its image, so Linux is assumed';

async function planned(written: string, flags: readonly string[] = [], of = file) {
    const { on, shelf } = await pressing();
    shelf.machinefile.set('@studio/macos', macos);
    shelf.machinefile.set('@studio/noble', ubuntu);
    shelf.machinefile.set(
        '@studio/job',
        "kind: machinefile\nsummary: 'A job.'\nimage: '@studio/macos'\n",
    );
    lay(join(on.project, file), written);
    const seen = await preview(on, of, flags);
    const guessed = seen.unknown.filter(({ kind }) => kind === 'target').map(({ says }) => says);
    return { guessed, target: seen.target };
}

afterEach(settled);

describe('targeted', () => {
    afterEach(released);

    // invariant: a preview shows the machine its file would make. One planned for Linux when the file asks for a Mac
    // shows a person steps no create of it will ever run.
    test.each([
        {
            of: file,
            target: { ...mac, by: 'image' },
            why: 'the image its file names',
            written: "image: '@studio/macos'\n",
        },
        {
            of: file,
            target: {
                arch: 'arm64',
                by: 'image',
                distro: 'ubuntu',
                release: '24.04',
                system: 'linux',
            },
            why: 'the version and the architecture of that image',
            written: "image: '@studio/noble'\n",
        },
        {
            of: file,
            target: { by: 'image', distro: 'macos', system: 'macos' },
            why: 'the image this build fetches by that name',
            written: 'image: macos\n',
        },
        {
            of: '@studio/job',
            target: { ...mac, by: 'image' },
            why: 'the image a file of the Library names',
            written: '{}\n',
        },
        {
            of: '@studio/macos',
            target: { ...mac, by: 'file' },
            why: 'the image itself',
            written: '{}\n',
        },
        {
            of: file,
            target: { by: 'file', distro: 'macos', system: 'macos' },
            why: 'the image its file builds',
            written: 'vm:\n    image:\n        system: macos\n',
        },
    ])('a preview plans for the system of $why', async ({ of, target, written }) => {
        // Given - a file, read with no system typed
        const seen = await planned(written, [], of);

        // Then - it is planned for that system, says who named it, and assumes none
        expect(seen.target).toStrictEqual(target);
        expect(seen.guessed.filter((says) => says === assumed)).toStrictEqual([]);
    });

    test('a file that names no system is planned for Linux, and the preview says it assumed it', async () => {
        // Given - a file that says nothing of its machine
        const seen = await planned('{}\n');

        // Then - Linux is said, and said to be assumed
        expect(seen.target).toStrictEqual({ by: 'assumed', system: 'linux' });
        expect(seen.guessed).toContain(assumed);
    });

    test('a system typed wins over the image of the file, whose version is then not taken', async () => {
        // Given - a file whose image is an Ubuntu, read for a Mac
        const seen = await planned("image: '@studio/noble'\n", ['macos']);

        // Then - the Mac is planned for, with no word of the image
        expect(seen.target).toStrictEqual({ by: 'flag', distro: 'macos', system: 'macos' });
    });
});
