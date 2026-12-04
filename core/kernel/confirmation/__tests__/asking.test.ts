import { asking, asName, doing, nameNeeded, needed, wordNeeded } from '../confirmation.ts';

describe('asking', () => {
    test('a call that destroys nothing is asked for the word in the verb of what it does, under the codes and types a destroying call is', () => {
        // Given - the action of a call that installs and runs
        const said = asking(doing('installs and runs', { consequence: 'x is installed' }));

        // Then - each sentence and repair says what it does, never "destroys", the codes and types kept, and asked again
        // for a name it keeps its verb
        expect([
            said.nameNeeded.when,
            said.needed.when,
            said.wordNeeded.when,
            said.nameNeeded.repair,
            [said.nameNeeded.code, said.needed.code, said.wordNeeded.code],
            [said.nameNeeded.type, said.needed.type, said.wordNeeded.type],
            asName(said.needed).when,
        ]).toStrictEqual([
            'the call installs and runs what is named above, and its name was not typed again to confirm it',
            'the call installs and runs what is named above, and nothing confirmed it',
            'the call installs and runs what is named above, and its word was not typed after --confirm',
            'read what it does, then run it again with --confirm and that name',
            [nameNeeded.code, needed.code, wordNeeded.code],
            [nameNeeded.type, needed.type, wordNeeded.type],
            said.nameNeeded.when,
        ]);
    });

    test('an action that names no verb destroys, in the words it always had', () => {
        // Given - the action of a call that destroys
        const said = asking({ consequence: 'x is deleted' });

        // Then - the modes it always had
        expect([said.nameNeeded, said.needed, said.wordNeeded, asName(needed)]).toStrictEqual([
            nameNeeded,
            needed,
            wordNeeded,
            nameNeeded,
        ]);
        expect(needed.when).toBe('the call destroys what is named above, and nothing confirmed it');
    });
});
