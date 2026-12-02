import { createHash } from 'node:crypto';

import { canonical, verify } from '../channel.ts';
import { buildA, described, named, refusal } from './__setup__/build.ts';

const past = '9007199254740993';

const channels = described(buildA());
const example = canonical(named(channels, 'example'));

function announced(written: string): string {
    return `sha256:${createHash('sha256').update(`spwn channel 1\n${written}`).digest('hex')}`;
}

function verified(written: string): string {
    return refusal(() => verify('example', announced(written), written));
}

function limited(min: string): string {
    return example.replace(
        '"Limits":[]',
        `"Limits":[{"Rule":"x","Says":"","Pattern":"","Min":${min}}]`,
    );
}

function presence(word: string): string {
    return example.replace('"Presence":"required"', `"Presence":"${word}"`);
}

describe('read', () => {
    test('a description a peer sends is refused where Go reads it', () => {
        // Given - the description of example, changed in one place each, and two that are read
        const cases = {
            'a limit that is read': limited('1'),
            'a limit whose Min is past 2^53': limited(past),
            'a presence that is a word of the four': presence('optional'),
            'a presence that is empty': presence(''),
            'a presence that is no word of the four': presence('odd'),
            'rules written as an empty list': example.replace('"Rules":null', '"Rules":[]'),
        };

        // When - each is verified against the mark it is announced with
        const refused = Object.fromEntries(
            Object.entries(cases).map(([does, written]) => [does, verified(written)]),
        );

        // Then - each says why
        expect(refused).toStrictEqual({
            'a limit that is read': '',
            'a limit whose Min is past 2^53':
                'the description of example is not a description: json: reads.Limits.Min holds a number, not a whole number',
            'a presence that is a word of the four': '',
            'a presence that is empty':
                'the description of example is not a description: json: answers.Fields.Presence holds "", which is no presence',
            'a presence that is no word of the four':
                'the description of example is not a description: json: answers.Fields.Presence holds "odd", which is no presence',
            'rules written as an empty list':
                'the description of example is not written canonically',
        });
    });
});
