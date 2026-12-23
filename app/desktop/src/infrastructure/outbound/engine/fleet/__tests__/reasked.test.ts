import { describe, expect, test } from 'vitest';

import { reaskedOf } from '../reasked.ts';

const call = { inputs: { name: 'm2' }, name: 'machines.delete', shown: { name: 'bench' } };
const failure = (code: string, seen?: string) => ({
    code,
    refused: true,
    when: 'no',
    ...(seen === undefined ? {} : { seen }),
});

describe('reasked', () => {
    test.each(['confirmation.changed', 'confirmation.mismatch'])(
        '%s asks again for what is there now',
        (code) => {
            // Given - a machine that is no longer what was shown
            const ran = reaskedOf(call, failure(code));

            // Then - a question, not an end
            expect(ran).toStrictEqual({
                again: { changed: true },
                kind: 'refused',
                said: 'bench changed since you were asked. Nothing was deleted.',
            });
        },
    );

    test.each(['devices.forget', 'devices.link'])(
        '%s of a device that is no longer the one shown is asked again',
        (name) => {
            // Given - the word the device's own book has for it
            const ran = reaskedOf({ inputs: { name: 'mini' }, name }, failure('device.changed'));

            // Then - a question, not an end
            expect(ran).toMatchObject({ again: { changed: true }, kind: 'refused' });
        },
    );

    test('an act on a machine made again since its question is asked again, once it carried its mark', () => {
        // Given - the same refusal, of an act that left with the mark and of one that did not
        const about = { inputs: { machine: 'dev' }, name: 'machinefile.follow' };
        const marked = reaskedOf(
            { ...about, marks: { dev: 'a' } },
            failure('confirmation.changed'),
        );

        // Then - a question for the first alone
        expect(marked).toMatchObject({ again: { changed: true }, kind: 'refused' });
        expect(reaskedOf(about, failure('confirmation.changed'))).toBeUndefined();
    });

    test('a guest that is not the one Spwn made has nothing to type, and says what to do', () => {
        // Given - the refusal no name passes
        const ran = reaskedOf(call, failure('machine.not-ours'));

        // Then - the way out is with Tart
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'Nothing was deleted: Spwn did not make what is now in the place of bench. Rename or delete it with Tart.',
        });
    });

    test('a doubt whose disk was not read names no size, and no other call is asked again', () => {
        // Given - the doubt of a deletion, and the same code from a stop
        const doubt = failure('machine.unproved', 'doubt:0123456789abcdef');

        // Then - its mark alone
        expect(reaskedOf(call, doubt)).toMatchObject({
            again: { doubt: true, mark: 'doubt:0123456789abcdef' },
        });
        expect(reaskedOf(call, doubt)).not.toHaveProperty('again.disk');
        expect(reaskedOf({ ...call, name: 'machines.stop' }, doubt)).toBeUndefined();
    });

    test.each([
        ['images.delete', 'Nothing was deleted'],
        ['images.update', 'Nothing changed'],
    ])('%s asks as a machine does, and says what did not happen', (name, nothing) => {
        // Given - an image in doubt, one that changed, and a doubt with no mark
        const about = { inputs: { image: 'macos' }, name };
        const seen = 'doubt:0123456789abcdef';
        const subject = 'It would go for good with its disk of 50 GB';
        const doubt = reaskedOf(about, { ...failure('image.unproved', seen), subject });
        const changed = reaskedOf(about, failure('confirmation.changed', seen));

        // Then - the doubt with its disk and mark, the change, and the engine's own words when nothing can be typed
        expect(doubt).toMatchObject({ again: { disk: 50, doubt: true, mark: seen } });
        expect(changed).toMatchObject({
            again: { changed: true, mark: seen },
            said: `macos changed since you were asked. ${nothing}.`,
        });
        expect(
            reaskedOf(about, { ...failure('image.unproved'), repair: 'run `it`' }),
        ).toStrictEqual({
            kind: 'refused',
            said: 'no. To go on: run it.',
        });
    });
});
