import { nameNeeded, needed, wordNeeded } from '../confirmation.ts';

describe('confirmation', () => {
    // invariant: a call that waits for its confirmation says that nothing ran and what it waits for, and its repair
    // says to read what it does: it never says that it destroys, since most calls it guards only change.
    test('testAConfirmationSaysWhatTheActWaitsForNeverThatItDestroys', () => {
        // Given - the three ways a call waits: a yes, its name typed again, its word typed again
        const modes = [needed, nameNeeded, wordNeeded];

        // Then - each says its wait and its repair in these words
        expect(modes.map((mode) => [mode.code, mode.when, mode.repair])).toStrictEqual([
            [
                'confirmation.needed',
                'nothing ran: the call waits for your yes to what it does',
                'read what it does, then run it again with --yes',
            ],
            [
                'confirmation.name-needed',
                'nothing ran: the call waits for its name typed again after --confirm, to do what follows',
                'read what it does, then run it again with --confirm and that name',
            ],
            [
                'confirmation.word-needed',
                'nothing ran: the call waits for its word typed after --confirm, to do what follows',
                'read what it does, then run it again with --confirm and the word its usage writes after it',
            ],
        ]);
    });
});
