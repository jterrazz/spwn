import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { structural } from '../../../../kernel/generator/__tests__/__setup__/around.ts';
import { namesOf, writtenIn } from '../../../../kernel/generator/__tests__/__setup__/covered.ts';
import { drawn } from '../../../../kernel/generator/__tests__/__setup__/drawn.ts';
import { accepts, weakened } from '../../../../kernel/generator/__tests__/__setup__/judge.ts';
import {
    ofSchema,
    ofShape,
    rulesOf,
} from '../../../../kernel/generator/__tests__/__setup__/places.ts';
import { strengthened } from '../../../../kernel/generator/__tests__/__setup__/stricter.ts';
import type { Drift } from '../../../../kernel/generator/__tests__/__setup__/stricter.ts';
import { document } from '../../../manifest.ts';

const file = fileURLToPath(new URL('../../../manifest.schema.json', import.meta.url));
const schema: unknown = JSON.parse(readFileSync(file, 'utf8'));

// value: the places of a manifest as the committed schema says them, and as the program's description does.
const shipped = ofSchema(schema);
const described = ofShape(document.describe(), document.named());

// value: why no manifest can show each.
const listed = 'every word listed beside it is a text, so the list refuses what is no text';
const sole =
    'it writes one key of three: a value with no keys passes all three arms, where one alone may';
const names = 'a name of a map is a text whatever the document says';

// value: the places of the committed schema that could say one thing less with no manifest to show it, each with why.
const silent: Readonly<Record<string, string>> = {
    '/properties/app/properties/install/properties/script/items/properties/family/type': listed,
    '/properties/app/properties/install/properties/script/items/properties/installed-if/type': sole,
    '/properties/app/properties/install/properties/script/items/properties/os/type': listed,
    '/properties/app/properties/install/properties/script/items/properties/shell/type': listed,
    '/properties/app/properties/install/properties/script/items/type': sole,
    '/properties/app/properties/installed-if/type': sole,
    '/properties/app/properties/prefer/properties/linux/type': listed,
    '/properties/app/properties/prefer/properties/macos/type': listed,
    '/properties/app/properties/updates/type': listed,
    '/properties/checks/items/properties/values/propertyNames/type': names,
    '/properties/defaults/items/properties/restarts/type': listed,
    '/properties/defaults/items/properties/type/type': listed,
    '/properties/files/items/type': sole,
    '/properties/manager/properties/keys/items/type': listed,
    '/properties/mcp/properties/accounts/propertyNames/type': names,
    '/properties/permissions/items/type': listed,
    '/type': 'a manifest is a map of keys before anything reads it: only those are drawn',
};

type Manifest = Readonly<Record<string, unknown>>;

function isManifest(value: unknown): value is Manifest {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: the manifests drawn from both sides, each once, with what the reading says of it. A rule it refuses by and
// the schema does not name is a refusal of the structure.
const named = new Set(rulesOf(shipped));
const manifests = [
    ...new Map(
        [shipped, described]
            .flatMap(drawn)
            .map((one) => [`${String(one.takes)} ${JSON.stringify(one.value)}`, one]),
    ).values(),
].flatMap(({ takes, value }) =>
    isManifest(value) ? [{ read: structural(document, value, named), takes, value }] : [],
);

// value: whether some manifest shows a schema to judge otherwise than the reading. A change below one key shows on
// the manifests that write it alone.
function shows([where, drifted]: Drift): boolean {
    const key = /^\/properties\/(?<key>[^/]+)\//u.exec(where)?.groups?.key;
    return manifests.some(
        ({ read, value }) =>
            (key === undefined || Object.hasOwn(value, key)) && accepts(drifted, value) !== read,
    );
}

// value: the places of the drifts no manifest shows.
function unseen(drifts: readonly Drift[]): readonly string[] {
    return drifts
        .filter((one) => !shows(one))
        .map(([where]) => where)
        .toSorted();
}

// invariant: what an editor says of a manifest is what the reading says of it, but for the rules across its keys,
// which the schema names and does not say.
describe('judged', () => {
    test('the committed schema says of each place what the program describes, its words, its limits and its rules', () => {
        // Given - the committed schema and the description, each read into places
        // Then - every closed list, pattern, limit and rule is the same on both sides
        expect(shipped).toStrictEqual(described);
    });

    test('every key and every word of either side is written in a manifest that both take', () => {
        // Given - the manifests drawn to be taken
        const taken = manifests.filter((one) => one.takes);

        // Then - neither side refuses one
        const refused = taken.filter(({ read, value }) => !read || !accepts(schema, value));
        expect(refused.map((one) => one.value)).toStrictEqual([]);

        // Then - no key and no word of either is left out
        const wrote = new Set(taken.flatMap(({ value }) => writtenIn(described, value)));
        const owed = [...namesOf(shipped), ...namesOf(described)];
        expect(owed.length).toBeGreaterThan(0);
        expect(owed.filter((one) => !wrote.has(one))).toStrictEqual([]);
    });

    test('both say the same of every manifest one change away', () => {
        // Given - the manifests drawn, and what each side says of them
        // Then - some are refused, and none by one side alone
        const apart = manifests.filter(({ read, value }) => accepts(schema, value) !== read);
        expect(manifests.some((one) => !one.read)).toBe(true);
        expect(apart.map((one) => one.value)).toStrictEqual([]);
    });

    test('a schema that says any one thing less is shown, but where the rest already says it', () => {
        // Given - each schema that says one thing less
        const less = weakened(schema);

        // Then - each has a manifest that shows it, or its reason why none can
        expect(less.length).toBeGreaterThan(200);
        expect(unseen(less)).toStrictEqual(Object.keys(silent).toSorted());
    });

    test('a schema that says any one thing more is shown', () => {
        // Given - each schema that says one thing more
        const more = strengthened(schema);

        // Then - each has a manifest that shows it
        expect(more.length).toBeGreaterThan(150);
        expect(unseen(more)).toStrictEqual([]);
    });
});
