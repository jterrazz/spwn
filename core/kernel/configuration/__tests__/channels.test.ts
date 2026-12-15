import { baked, buildOf, channelOf, channels } from '../channels.ts';

// value: the channel a word bakes in, or the sentence it is refused with.
function refused(word: string): string {
    try {
        return channelOf(word);
    } catch (error) {
        return error instanceof Error ? error.message : '';
    }
}

describe('channels', () => {
    test('a program runs as the channel its build baked in, and a run from the sources as next', () => {
        // Given - the words a build may bake in, and none

        // Then - each word its channel, no word `next`, and these sources were baked as nothing
        expect([
            channelOf('release'),
            channelOf('next'),
            channelOf(undefined),
            baked,
        ]).toStrictEqual(['release', 'next', 'next', 'next']);
    });

    test('a build says the words baked in without blanks, and a tree with no git says none', () => {
        // Given - the words a build of a commit bakes in, those of a tree with no git, and none

        // Then - the first is kept, the blanks of the second leave nothing, as no word does
        expect([buildOf('cb9e6ef91a 2026-12-15'), buildOf(' '), buildOf(undefined)]).toStrictEqual([
            'cb9e6ef91a 2026-12-15',
            '',
            '',
        ]);
    });

    test('a word that names no channel is refused before anything runs', () => {
        // Given - builds that baked a word of no channel

        // Then - each is refused, named
        expect(['Release', '', 'beta'].map((word) => refused(word))).toStrictEqual([
            'the program was built as the channel "Release", which is neither release nor next',
            'the program was built as the channel "", which is neither release nor next',
            'the program was built as the channel "beta", which is neither release nor next',
        ]);
    });

    test('each channel is named by three words: its app, its leaf and its id', () => {
        // Given - the table of the channels

        // Then - the release is new, and next keeps the names it had
        expect(channels).toStrictEqual({
            next: { app: 'Spwn Next', id: 'sh.spwn.next', leaf: 'spwn-next' },
            release: { app: 'Spwn', id: 'sh.spwn.app', leaf: 'spwn' },
        });
    });
});
