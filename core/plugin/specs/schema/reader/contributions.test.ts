import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { exercises } from '../../../../kernel/schema/schema.ts';
import { document } from '../../../manifest.ts';

type Example = {
    readonly does: string;
    readonly given: string;
    readonly proves: readonly string[];
    readonly says?: readonly string[];
};

function texts(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function example(value: unknown): value is Example {
    return (
        typeof value === 'object' &&
        value !== null &&
        'does' in value &&
        typeof value.does === 'string' &&
        'given' in value &&
        typeof value.given === 'string' &&
        'proves' in value &&
        texts(value.proves) &&
        value.proves.length > 0 &&
        (!('says' in value) || texts(value.says))
    );
}

const examples: unknown = Bun.YAML.parse(
    readFileSync(join(import.meta.dir, '..', 'contributions.cases.yaml'), 'utf8'),
);
const properties = new Map(document.properties().map((property) => [property.path, property]));

describe('contributions', () => {
    test('each contribution is read whole or refused at the stated property and position', () => {
        // Given - the reader cases and their claims, excluding effects that need a machine
        if (!Array.isArray(examples) || !examples.every(example)) {
            throw new TypeError('expected a list of manifest cases');
        }
        const seen = examples.map(({ does, given, proves }) => {
            const [root, refused] = document.judge('entry.yaml', given);
            const errors = proves.flatMap((claim) => {
                const [key = '', proof = ''] = claim.split(' ');
                const property = properties.get(key);
                if (property === undefined || !property.owes.includes(proof)) {
                    return [claim];
                }
                return proof === 'effect' ? [] : [exercises(property, proof, root, refused)];
            });
            return { does, errors: errors.filter(Boolean), says: refused.sentences() };
        });

        // Then - every expected sentence matches, and every reader claim exercises its own rule
        expect(seen.length).toBeGreaterThan(0);
        expect(seen).toStrictEqual(
            examples.map(({ does, says = [] }) => ({ does, errors: [], says: [...says] })),
        );
    });
});
