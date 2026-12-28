import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import type { Key } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { commit, sleeping } from '../../../__tests__/machinefile/nights.ts';
import { eachWord, listOfWords } from '../../../__tests__/machinefile/proofs.ts';
import { plan } from '../../../contract/documents.ts';

const file = '@studio/dev';
const shelf = { [file]: { commit, text: 'words: [hello, left]\n' } };

// value: a key that says each word of its document, whose step `left` says by its answer that it left its work, and
// that says beside its steps what the proof holds in `now`; each time it is asked is counted.
function leaving(now: { asked: number; says: string }): Key {
    return defineKey({
        items: eachWord,
        left: (output) => (output.trim() === 'left' ? 'the folder was left whole' : undefined),
        name: 'words',
        notices: async () => {
            now.asked += 1;
            return await Promise.resolve([now.says]);
        },
        plan: async (_context, _machine, wanted) =>
            await Promise.resolve(wanted.map((word) => writes(`say ${word}`, ['say', word]))),
        remove: async () => await Promise.resolve([]),
        wanted: listOfWords,
    });
}

// value: what an answer written as JSON gives by that name.
function field(answer: string, name: string): unknown {
    const read: unknown = JSON.parse(answer);
    return typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined;
}

describe('left', () => {
    afterEach(settled);

    test('nights whose step leaves its work end well, say it once in the listing and never as a failure, and ask for no notice', async () => {
        // Given - a machine that follows a file with an hour, whose second step leaves its work
        const now = { asked: 0, says: 'a program is using it' };
        const { ask, journal, left, night } = await sleeping({ keys: [leaving(now)], shelf });
        await ask('follow', file, '--nightly', '03:00');
        await night('2026-12-01T12:00');
        const before = now.asked;

        // When - two nights come
        const ran = await night('2026-12-02T03:00');
        await night('2026-12-03T03:00');
        const asked = now.asked - before;
        const listed = await left();

        // Then - both steps ran, the journal has no line, and the listing says once what was left
        expect([ran, journal, asked]).toStrictEqual([[['say hello', 'say left'], ''], [], 0]);
        expect(listed).toStrictEqual([{ key: 'words', says: 'the folder was left whole' }]);
    });

    test('a sentence of the plan that the step says again is read once in the answer of the apply', async () => {
        // Given - a key whose plan already says what its step answers
        const now = { asked: 0, says: 'the folder was left whole' };
        const { ask } = await sleeping({ keys: [leaving(now)], shelf });
        const { digest } = strict(await ask('plan', file), plan);

        // When - it is applied
        const answer = await ask('apply', file, '--yes', '--seen', digest);

        // Then - it is there once
        expect(field(answer, 'notices')).toStrictEqual([
            { key: 'words', says: 'the folder was left whole' },
        ]);
    });

    test('a plan says the notice beside its steps, and one that changes leaves the digest as it was', async () => {
        // Given - a plan read while a program is at work
        const now = { asked: 0, says: 'a program is using it' };
        const { ask } = await sleeping({ keys: [leaving(now)], shelf });
        const planned = await ask('plan', file);

        // When - the program ends, and the plan read is applied
        now.says = 'nothing is using it';
        const digest = String(field(planned, 'digest'));
        const applied = await ask('apply', file, '--seen', digest, '--yes');

        // Then - the plan named the program, and the apply ran, with what it saw then and what it left
        const notices = [planned, applied].map((one) => field(one, 'notices'));
        expect(notices).toStrictEqual([
            [{ key: 'words', says: 'a program is using it' }],
            [
                { key: 'words', says: 'nothing is using it' },
                { key: 'words', says: 'the folder was left whole' },
            ],
        ]);
    });
});
