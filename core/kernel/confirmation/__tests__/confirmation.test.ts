import { nameNeeded, needed, wordNeeded } from '../confirmation.ts';

describe('confirmation', () => {
    test('every act that confirms says one neutral sentence: the call changes what is named above, never that it destroys', () => {
        // Given - the three ways a call waits for the word

        // Then - each says the call changes (or opens) what is named above, and its repair reads it, never "destroys" nor "lost"
        expect([
            needed.when,
            nameNeeded.when,
            wordNeeded.when,
            needed.repair,
            nameNeeded.repair,
            wordNeeded.repair,
        ]).toStrictEqual([
            'the call changes what is named above, and nothing confirmed it',
            'the call changes what is named above, and its name was not typed again to confirm it',
            'the call changes or opens what is named above, and its word was not typed after --confirm',
            'read what is named above, then run it again with --yes',
            'read what is named above, then run it again with --confirm and that name',
            'read what is named above, then run it again with --confirm and the word its usage writes after it',
        ]);
    });
});
