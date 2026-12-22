import { fitting } from '../../../schema/spelled.ts';
import type { Key, Place } from './places.ts';

// value: a document drawn, and whether the place it was drawn from takes it; when it does not say, the document stands
// beside one it takes and is there to be judged by both.
export type Drawn = { readonly takes: boolean; readonly value: unknown };

type Keyed = Readonly<Record<string, unknown>>;

const beside = (value: unknown): Drawn => ({ takes: false, value });
const taken = (value: unknown): Drawn => ({ takes: true, value });

// value: one value of each type, and texts no pattern or list of words expects.
const others = [true, 7, null, '', '~ !', [], {}, ['~ !'], { '': '' }].map(beside);

// value: a pattern once for each word of each choice it writes out, `(macos|linux)`, so every one is spelled.
function written(pattern: string): readonly string[] {
    const choice = /\((?<words>[a-z]+(?:\|[a-z]+)+)\)/u.exec(pattern);
    const words = choice?.groups?.words;
    return choice === null || words === undefined
        ? [pattern]
        : words.split('|').flatMap((word) => written(pattern.replace(choice[0], () => word)));
}

// value: the texts a place takes: of a pattern, several of each of its choices; of any text, one of a letter and one
// longer.
function texts(pattern: string): readonly string[] {
    if (pattern === '') {
        return ['a', 'text'];
    }
    const spelled = written(pattern).flatMap((one) =>
        [0, 1, 2, 3].map((variant) => fitting([one], variant)),
    );
    return [...new Set(spelled)];
}

// value: a text one letter away: one more, one less, in the other case.
function twisted(text: string): readonly string[] {
    return [`${text}a`, `${text}/`, `-${text}`, text.slice(0, -1), text.toUpperCase()];
}

// value: the smallest value a place takes.
function least(place: Place): unknown {
    switch (place.form) {
        case 'either': {
            return place.of.map(least).at(0);
        }
        case 'keys': {
            return base(place.keys);
        }
        case 'list': {
            return Array.from({ length: place.least }, () => least(place.of));
        }
        case 'map': {
            return {};
        }
        case 'text': {
            return texts(place.pattern).at(0);
        }
        default: {
            return place.words.at(0);
        }
    }
}

function base(keys: readonly Key[]): Keyed {
    return Object.fromEntries(
        keys
            .filter((one) => one.always || one.among[0] === one.key)
            .map((one) => [one.key, least(one.place)]),
    );
}

function without(value: Keyed, keys: readonly string[]): Keyed {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

// value: the smallest object, with each value of each key in turn, each key taken out, a strange one put in, and two
// keys of which only one may be written.
function ofKeys(keys: readonly Key[]): readonly Drawn[] {
    const whole = base(keys);
    return [
        taken(whole),
        beside({ ...whole, 'a stranger': true }),
        ...keys.flatMap((one) => [
            beside(without(whole, [one.key])),
            beside({ ...whole, [one.key]: least(one.place) }),
            ...drawn(one.place).map(({ takes, value }) => ({
                takes,
                value: { ...without(whole, one.among), [one.key]: value },
            })),
        ]),
    ];
}

function ofList(place: Extract<Place, { form: 'list' }>): readonly Drawn[] {
    const items = drawn(place.of);
    const some = items.filter((one) => one.takes).map((one) => one.value);
    return [
        { takes: place.least === 0, value: [] },
        ...items.map(({ takes, value }) => ({ takes, value: [value] })),
        ...some.map((value) => ({ takes: !place.once, value: [value, value] })),
        taken(some),
    ];
}

function ofMap(place: Extract<Place, { form: 'map' }>): readonly Drawn[] {
    const names = drawn(place.names).filter((one) => typeof one.value === 'string');
    return [
        taken({}),
        ...names.map(({ takes, value }) => ({
            takes,
            value: { [String(value)]: least(place.of) },
        })),
        ...drawn(place.of).map(({ takes, value }) => ({
            takes,
            value: { [String(least(place.names))]: value },
        })),
    ];
}

function inside(place: Place): readonly Drawn[] {
    switch (place.form) {
        case 'either': {
            return place.of.flatMap(drawn);
        }
        case 'keys': {
            return ofKeys(place.keys);
        }
        case 'list': {
            return ofList(place);
        }
        case 'map': {
            return ofMap(place);
        }
        case 'text': {
            const spelled = texts(place.pattern);
            return [
                { takes: place.least === 0 && place.pattern === '', value: '' },
                ...spelled.map(taken),
                ...spelled.flatMap(twisted).map(beside),
            ];
        }
        default: {
            return place.words.map(taken);
        }
    }
}

// value: the documents of a place: every word of every closed list and every key it takes, each written in the
// smallest document that holds it, and beside each one a change away; each change is made once, at its own place, so
// they grow with the places and not with their product.
export function drawn(place: Place): readonly Drawn[] {
    return [...others, ...inside(place)];
}
