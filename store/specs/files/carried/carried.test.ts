import { readFileSync } from 'node:fs';

import { effects, files } from '../../../store.ts';

describe('carried', () => {
    test('the store carries three effects, each named after the plugin it applies', () => {
        // Given - the effects the store lists

        // When - their names are read
        const names = effects.map((one) => one.name);

        // Then - they are the three plugins whose setting needs more than a manifest, and each is sound
        expect(names).toStrictEqual(['authorized-key', 'git-identity', 'git-signing']);
        expect(effects.map((one) => one.sound())).toStrictEqual([undefined, undefined, undefined]);
    });

    test('the program carries every folder of a kind as it is written, and the file of the zone is none of them', () => {
        // Given - the files the program carries, and a manifest as the folder holds it

        // When - they are listed, and that manifest is read through them
        const names = files.names();
        const written = readFileSync(new URL('../../../plugins/git-signing.yaml', import.meta.url));

        // Then - the manifest is there byte for byte; the zone's own file and the folders of no kind are not
        expect(Buffer.from(files.read('plugins/git-signing.yaml')).equals(written)).toBe(true);
        expect([
            names.includes('plugins/git-signing.yaml'),
            names.includes('images/ubuntu-24.04.yaml'),
            names.includes('zone.yaml'),
            names.some((name) => name.startsWith('specs/')),
        ]).toStrictEqual([true, true, false, false]);
    });
});
