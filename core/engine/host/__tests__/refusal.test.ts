import type { Extension } from '../../../extension/extension.ts';
import { homeFiles, hostFiles, runAsRoot, runOnMachine } from '../../../extension/extension.ts';
import { example } from '../../specs/extensiontest/__fixtures__/example.ts';
import { grants, listed, refused, validate } from '../host.ts';

describe('refusal', () => {
    test('the grants the API knows are four, and a grant declared twice is refused as an extension the core cannot hold', () => {
        // Given - the specimen with a grant declared twice
        const e = example();
        const twice = validate({ ...e, grants: [runOnMachine, runOnMachine] });

        // Then - the four grants are the API's, and the repeated one is refused with the mode of the host
        expect(grants).toStrictEqual([runOnMachine, hostFiles, runAsRoot, homeFiles]);
        expect(twice?.mode).toBe(refused);
        expect(twice?.message).toContain('is unknown, or declared twice');
    });

    test('the pages an extension lists are its pages with their icon and place, or the pages of its outline while it is one', () => {
        // Given - the specimen, and an outline that lists one page
        const e = example();
        const outlined: Extension = {
            name: 'later',
            outline: { pages: [{ icon: 'plug', id: 'later', order: 3, title: 'Later' }] },
            space: 'machine',
            summary: 'An extension to come.',
        };

        // When - each is listed
        const given = listed(e);
        const promised = listed(outlined);

        // Then - the first lists what it gives, the second what it promises
        expect(given.map((one) => [one.id, one.order, one.title])).toStrictEqual([
            ['example', 7, 'Example'],
        ]);
        expect(promised.map((one) => one.id)).toStrictEqual(['later']);
    });
});
