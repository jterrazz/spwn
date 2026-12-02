import {
    arm,
    atLeast,
    bool,
    defaulted,
    Document,
    effect,
    enumOf,
    exactlyOne,
    label,
    list,
    maybe,
    nonEmpty,
    object,
    optional,
    pattern,
    required,
    retired,
    rule,
    string,
    unique,
} from '../../schema.ts';

const way = exactlyOne('way', 'is cooked one way, by `boil` or by `fry`');

export const cooked = object('a step', 'One thing done.', {
    boil: arm(way, string(), 'What is boiled.', effect),
    fry: arm(way, string(), 'What is fried.', effect),
});

const filled = string(nonEmpty());

export const noted = object('a note', 'A word of the cook.', {
    says: required(filled, 'The word.', label),
});

const lowercase = string(pattern('^[a-z]+$', 'lowercase letters'));
const steps = list(cooked, atLeast(1));
const tags = list(filled, unique());
const fire = enumOf({ says: 'a slow fire', value: 'low' }, { says: 'a quick fire', value: 'high' });

export const recipe = object(
    'a recipe',
    'What is cooked, step by step.',
    {
        name: required(lowercase, 'Its name.', label),
        serves: defaulted(bool(), true, 'Whether it is served.', label),
        steps: required(steps, 'What is done, in order.', effect),
        tags: optional(tags, 'The words it is found by.', label),
        heat: optional(fire, 'The fire.', effect),
        note: optional(maybe(noted), 'A word of the cook.', label),
    },
    rule('hot-says-why', 'heat', (r) =>
        r.heat === 'high' && (r.tags ?? []).length === 0
            ? 'it is hot and has no tag: a hot recipe says why'
            : '',
    ),
);

export const recipes = new Document({
    address: 'docs/recipes.md',
    kind: 'recipe',
    retired: [retired('title', 'it is `name` now'), retired('steps.roast', 'it is `fry` now')],
    root: recipe,
});
