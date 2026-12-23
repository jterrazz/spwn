import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { fixtureFleet } from '../fleet.ts';
import { EXTENSIONS } from '../found.ts';
import { clock, value } from './bench.ts';

const SHIPPED = new URL('../../../../../../../extensions/', import.meta.url);

// value: the two extensions the demo keeps under the id of their tab.
const TABS: Readonly<Record<string, string>> = { activity: 'usage', ports: 'network' };

// value: the vault is the engine's own and ships without an extension; its tab keeps its words.
const VAULT = 'passwords';
const extensions = EXTENSIONS.filter((one) => one.id !== VAULT);

const word = (declared: string, field: string): string =>
    new RegExp(`^ +(?:- )?${field}: ['"]?(?<said>[^'"\\n]+)`, 'mu').exec(
        declared.slice(declared.search(/^pages:/mu)),
    )?.groups?.said ?? '';

const DECLARED = readdirSync(SHIPPED, { withFileTypes: true })
    .filter((one) => one.isDirectory() && !/^(?:\.|example|node_modules)/u.test(one.name))
    .map(({ name }) => {
        const declared = readFileSync(new URL(`${name}/extension.yaml`, SHIPPED), 'utf8');
        return [name, `${word(declared, 'title')}, ${word(declared, 'icon')}`] as const;
    });

describe('found', () => {
    test('each extension is named and drawn as the shipped extension declares it, and none is made up', () => {
        // Given - what the shipped extensions declare, by the ids of the demo
        const demo = new Map(DECLARED.map(([id, said]) => [TABS[id] ?? id, said]));
        const real = value(fixtureFleet({ timer: clock(), variant: 'real' }).extensions);

        // Then - both fixtures say the same
        expect(DECLARED.length).toBeGreaterThan(0);
        expect(DECLARED.map(([id]) => id)).not.toContain(VAULT);
        expect(extensions.map((one) => [one.id, `${one.name}, ${one.ic}`])).toStrictEqual(
            extensions.map((one) => [one.id, demo.get(one.id)]),
        );
        expect(real.map((one) => `${one.name}, ${one.icon}`).toSorted()).toStrictEqual(
            [...demo.values()].toSorted(),
        );
    });
});
