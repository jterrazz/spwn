import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { statusOf } from '../../../core/engine/engine/contract/status.ts';
import { list } from '../../../core/engine/findings/contract/findings.ts';
import { describe as described } from '../../../core/kernel/schema/schema.ts';
import { always } from '../../../core/kernel/schema/shape.ts';
import type { Shape } from '../../../core/kernel/schema/shape.ts';
import { read } from '../../../core/machine/overview/contract/overview.ts';
import { formOf, neededBy, shapeOf } from './__setup__/swift.ts';

const panel = new URL(
    '../../../app/desktop/native/macos/menubar/sources/panel/',
    import.meta.url,
);
const sourceOf = (file: string): string => readFileSync(fileURLToPath(new URL(file, panel)), 'utf8');

const answers: Readonly<Record<string, Shape>> = {
    Needs: described(list.answers),
    Overview: described(read.answers),
    Status: described(statusOf.answers),
};

function below(name: string, word: string): Shape {
    const held = answers[name]?.fields.find((one) => one.key === word)?.shape;
    if (held === undefined) {
        throw new Error(`${name} has no ${word}`);
    }
    return held.of ?? held;
}

const documents: Readonly<Record<string, Shape>> = {
    ...answers,
    Brief: below('Overview', 'lines'),
    Count: below('Needs', 'counts'),
    MachineNeed: below('Overview', 'needs'),
    Need: below('Needs', 'needs'),
};

// invariant: Swift runs on a Mac alone (`make mac-menubar`), so its declared reader is held to the engine's contracts here,
// by its source: a word a contract gains fails this suite until the panel lists it.
describe('panel', () => {
    test.each(Object.keys(answers))('the panel lists every word %s can answer', (name) => {
        const declared = answers[name];

        // Then - each word of the contract is there, in its form, and no other
        expect(shapeOf(sourceOf('Documents.swift'), name)).toStrictEqual(
            declared === undefined ? 'value' : formOf(declared),
        );
    });

    test.each(Object.keys(documents))('the panel needs of %s only what is always said', (name) => {
        const said = documents[name]?.fields
            .filter((one) => one.presence === always)
            .map((one) => one.key);

        // Then - no word the engine may leave out is one the panel cannot do without
        const needed = neededBy(sourceOf('Documents.swift'), name);
        expect(needed.length).toBeGreaterThan(0);
        expect(needed.filter((word) => said?.includes(word) !== true)).toStrictEqual([]);
    });

    test('a word the panel does not list is passed over', () => {
        // Then - the one place that meets an unknown word lets the answer be read
        const unknown = [...sourceOf('Heard.swift').matchAll(/words\[key\] else \{ (?<then>.+) \}/gu)];
        expect(unknown.map((one) => one.groups?.['then'])).toStrictEqual(['return true']);
    });
});
