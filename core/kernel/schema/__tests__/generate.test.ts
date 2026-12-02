import {
    arm,
    atLeast,
    bool,
    defaulted,
    Document,
    effect,
    enumOf,
    exactlyOne,
    generate,
    generated,
    label,
    list,
    maybe,
    nonEmpty,
    object,
    optional,
    print,
    required,
    string,
    unique,
} from '../schema.ts';
import type { Described } from '../schema.ts';
import { noted, recipes } from './__setup__/recipes.ts';

const way = exactlyOne('way', 'is cooked one way, by `boil` or by `fry`');

const lax = new Document({
    kind: 'recipe',
    root: object('a recipe', 'What is cooked.', {
        name: required(string(), 'Its name.', label),
        serves: defaulted(bool(), true, 'Whether it is served.', label),
        steps: required(
            list(
                object('a step', 'One thing done.', {
                    boil: arm(way, string(), 'What is boiled.', effect),
                    fry: arm(way, string(), 'What is fried.', effect),
                }),
                atLeast(1),
            ),
            'What is done.',
            effect,
        ),
        tags: optional(list(string(nonEmpty()), unique()), 'The words.', label),
        heat: optional(
            enumOf({ says: '', value: 'low' }, { says: '', value: 'high' }),
            'The fire.',
            effect,
        ),
        note: optional(maybe(noted), 'A word.', label),
    }),
});

// value: a document that reads with one description and says it has another: what a derivation that lies looks like.
const lying: Described = {
    describe: () => recipes.describe(),
    gone: () => [],
    judge: (file, raw) => lax.judge(file, raw),
    named: () => recipes.named(),
    page: () => recipes.page(),
    properties: () => recipes.properties(),
};

// value: a seeded draw for the fuzz, the same bytes for the same seed.
function* drawn(seed: number): Generator<number> {
    let state = seed >>> 0;
    for (;;) {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        yield state;
    }
}

const pieces = [
    ':',
    '-',
    ' ',
    '\n',
    '[',
    ']',
    '{',
    '}',
    ',',
    '#',
    '&a',
    '*a',
    '!',
    "'",
    '"',
    '|',
    '>',
    '\t',
    '?',
    '<<',
    '\u0000',
    'é',
    '---',
];

function mutated(raw: string, seed: number): string {
    const draw = drawn(seed);
    let written = raw;
    const next = (count: number): number => (draw.next().value ?? 0) % Math.max(count, 1);
    for (let round = next(4); round > 0; round--) {
        const at = next(written.length + 1);
        written =
            written.slice(0, at) +
            (pieces[next(pieces.length)] ?? '') +
            written.slice(at + next(3));
    }
    return written;
}

const odd = [
    '',
    'kind: recipe\n',
    '- a\n- b\n',
    'kind: [',
    'a: &x 1\nb: *x\n',
    'kind: recipe\n---\nkind: recipe\n',
    '\t\u0000',
    '{kind: recipe, steps: [{boil: 1, fry: 2}]}',
    '[]0',
];

describe('generate', () => {
    test('testWhatComesFreeFromADescriptionHolds', () => {
        // Given - the recipe, over 64 seeds

        // Then - every generated document is read, prints back the same, and each mutation is refused where it was made
        expect(generated(recipes, 64)).toStrictEqual([]);
    });

    test('testAReadingThatForgetsARefusalIsCaught', () => {
        // Given - a reading with no pattern, described with one
        const faults = generated(lying, 16).join('\n');

        // Then - the mutation its pattern owes catches it
        expect(faults).toContain('`name` owes `does-not-fit`, and its mutation is not refused so');
    });

    test('testAPrintReadsBackAsTheSameTree', () => {
        // Given - texts that a printer could spoil: quotes, a colon, a yes or no, a number, an empty text
        const given =
            'kind: recipe\nname: "a: b"\nserves: true\nsteps:\n    - boil: "yes"\n    - fry: "\\"quoted\\""\ntags: ["1", "", "no"]\nnote: {says: "é"}\nextra: []\nmore: {}\n';
        const [root] = recipes.judge('soup.yaml', given);
        const printed = root === null ? '' : print(root);
        const [again] = recipes.judge('soup.yaml', printed);

        // Then - the print reads back as the same tree, in its one form
        expect(again === null ? '' : print(again)).toBe(printed);
        expect(printed).toBe(
            'kind: "recipe"\nname: "a: b"\nserves: true\nsteps:\n    - boil: "yes"\n    - fry: "\\"quoted\\""\ntags:\n    - "1"\n    - ""\n    - "no"\nnote:\n    says: "é"\nextra: []\nmore: {}\n',
        );
    });

    test('fuzzTheReadingNeverPanics', () => {
        // Given - generated documents and odd ones, each mutated over 2,000 seeds
        const seeds = [
            ...Array.from({ length: 8 }, (_, seed) => print(generate(recipes, seed))),
            ...odd,
        ];
        const faults: string[] = [];
        for (let seed = 0; seed < 2000; seed++) {
            const raw = mutated(seeds[seed % seeds.length] ?? '', seed);
            const [root, refusals] = recipes.judge('fuzz.yaml', raw);
            const placeless = refusals.list.filter(
                (one) => one.line < 1 || one.column < 1 || one.says === '' || one.rule === '',
            );
            const printed = refusals.length === 0 && root !== null ? print(root) : '';
            const [again, refused] =
                printed === '' ? [null, { length: 0 }] : recipes.judge('fuzz.yaml', printed);
            if (
                placeless.length > 0 ||
                refused.length > 0 ||
                (again !== null && print(again) !== printed)
            ) {
                faults.push(JSON.stringify(raw));
            }
        }

        // Then - every refusal has a place and a sentence, and a document read whole prints one read whole again
        expect(faults).toStrictEqual([]);
    });
});
