import { bites } from '../schema.ts';
import { property } from './__setup__/property.ts';
import { recipes } from './__setup__/recipes.ts';

// value: a fake kitchen: it lights the fire a recipe asks for, and answers what it saw.
function lit(want: string): (document: string) => string {
    return (document) => {
        const [read, , refusals] = recipes.parse('soup.yaml', document);
        if (refusals.length > 0) {
            return refusals.error();
        }
        return read?.heat === want
            ? ''
            : `the fire is \`${read?.heat ?? ''}\`, where \`${want}\` was asked`;
    };
}

// value: a fake kitchen that lights any fire, and sees only that one is lit.
function anyFire(document: string): string {
    const [read] = recipes.parse('soup.yaml', document);
    return (read?.heat ?? '') === '' ? 'no fire is lit' : '';
}

// value: a fake table that serves only a recipe that says it is served.
function served(document: string): string {
    const [read] = recipes.parse('soup.yaml', document);
    return read?.serves === true ? '' : 'nothing is served';
}

const hot = 'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: high\ntags: [winter]\n';

type Proof = {
    readonly document: string;
    readonly path: string;
    readonly run: (document: string) => string;
    readonly says: string[];
};

describe('proof', () => {
    test.each<readonly [string, Proof]>([
        [
            'a fire that is lit as asked',
            { document: hot, path: 'heat', run: lit('high'), says: [] },
        ],
        [
            'a run that sees nothing',
            {
                document: hot,
                path: 'heat',
                run: () => '',
                says: [
                    'its run stays green without `heat`: claimed, not exercised',
                    'its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised',
                ],
            },
        ],
        [
            'a run that sees a fire, never which',
            {
                document: hot,
                path: 'heat',
                run: anyFire,
                says: [
                    'its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised',
                ],
            },
        ],
        [
            'a default the run cannot tell from its absence',
            {
                document: 'kind: recipe\nname: soup\nsteps:\n    - boil: water\nserves: true\n',
                path: 'serves',
                run: served,
                says: ['its run stays green without `serves`: claimed, not exercised'],
            },
        ],
        [
            'a run red on its own document',
            {
                document: hot,
                path: 'heat',
                run: lit('low'),
                says: [
                    'its run is red on its own document: the fire is `high`, where `low` was asked',
                ],
            },
        ],
        [
            'a property its document does not write',
            {
                document: hot,
                path: 'note.says',
                run: lit('high'),
                says: ['its document does not write `note.says`'],
            },
        ],
        [
            'a key written twice, both writings kept as the oracle keeps them',
            {
                document:
                    'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\nheat: high\n',
                path: 'heat',
                run: (document) => (/heat: "?high/u.test(document) ? '' : 'no high fire'),
                says: [
                    'its run stays green without `heat`: claimed, not exercised',
                    'its run stays green with each value at `heat` swapped for the next word of `low`, `high`: claimed, not exercised',
                ],
            },
        ],
        [
            'a property below a list, taken out of every item',
            {
                document:
                    'kind: recipe\nname: soup\nsteps:\n    - fry: onions\n    - fry: leeks\nheat: low\n',
                path: 'steps.fry',
                run: lit('low'),
                says: [],
            },
        ],
    ])('testAnEffectProofBites: %s', (_does, given) => {
        // Given - a property, its case's document, and a run on a fake system
        const faults = bites(property(given.path), given.document, given.run);

        // Then - the run proves the effect only when it bites
        expect(faults).toStrictEqual(given.says);
    });
});
