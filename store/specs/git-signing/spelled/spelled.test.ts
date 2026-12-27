import { effect } from '../../../machines/plugins/git-signing/effect.ts';

describe('spelled', () => {
    test('theConfigurationNamesItsFileFromTheHome', () => {
        // Given - the steps that set signing and the steps that take it back
        const set = effect().set?.('on') ?? [];
        const undo = effect().undo ?? [];

        // When - the word each names the file of the signing by is read
        const named = [set.at(-1), undo[0]].map((step) => step?.run().at(-1));

        // Then - it is the file from the home with `~/`, since git reads a path without it from the folder of the configuration
        expect(named).toStrictEqual(['~/.config/git/spwn-signing', '~/.config/git/spwn-signing']);
    });
});
