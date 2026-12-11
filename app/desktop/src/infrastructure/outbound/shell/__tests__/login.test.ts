import { describe, expect, test } from 'vitest';

import { refusalOf, switchedOf } from '../login.ts';

describe('login', () => {
    test('the process’s answer to a press is read in the words the window knows', () => {
        // Given - each word `login_show` answers, then a word it does not and an answer of no shape

        // When - each is read
        const read = [
            switchedOf({ kind: 'shown' }),
            switchedOf({ kind: 'hidden' }),
            switchedOf({ kind: 'approval' }),
            switchedOf({ kind: 'unsupported' }),
            switchedOf({ kind: 'other' }),
            switchedOf(undefined),
        ];

        // Then - shown is granted, hidden not asked, approval denied, unsupported not on this Mac, the rest not read
        expect(read).toStrictEqual([
            { login: 'granted', state: 'switched' },
            { login: 'not-asked', state: 'switched' },
            { login: 'denied', state: 'switched' },
            { login: 'unavailable', state: 'switched' },
            { login: 'unread', state: 'switched' },
            { login: 'unread', state: 'switched' },
        ]);
    });

    test('a refused press keeps macOS’s words, and a silent process says it did not answer', () => {
        // Given - the process's refusal, a refusal in plain words, and nothing

        // When - each is read
        const said = [
            refusalOf(
                {
                    code: 'login.not-switched',
                    message: 'SMAppServiceErrorDomain 1: Operation not permitted',
                },
                'Spwn',
            ),
            refusalOf('this build has no login item to switch', 'Spwn'),
            refusalOf(undefined, 'Spwn'),
            refusalOf(undefined, 'Spwn Next'),
        ];

        // Then - macOS's words, the process's, and that it did not answer, named as the shell names its app
        expect(said).toStrictEqual([
            'SMAppServiceErrorDomain 1: Operation not permitted',
            'this build has no login item to switch',
            'Spwn did not answer: it may be closing',
            'Spwn Next did not answer: it may be closing',
        ]);
    });
});
