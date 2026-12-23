import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { TITLES } from '../titled.ts';

const STORE = new URL('../../../../../../store/', import.meta.url);

const read = (path: string): string => readFileSync(new URL(path, STORE), 'utf8');

const SHIPPED = readdirSync(new URL('plugins/', STORE))
    .filter((file) => file.endsWith('.yaml'))
    .flatMap((file) => {
        const [, checks = ''] = read(`plugins/${file}`).split(/^checks:$/mu);
        const [own = ''] = checks.split(/^\S/mu);
        return [...own.matchAll(/^ {4}- name: ['"]?(?<name>[a-z0-9-]+)/gmu)].map(
            ({ groups }) => groups?.name ?? '',
        );
    });

const PLUGINS = new Set(
    [...read('titles.yaml').matchAll(/^ {4}(?<id>[a-z0-9-]+): /gmu)].map(
        ({ groups }) => groups?.id ?? '',
    ),
);

describe('titled', () => {
    test('every check the store ships has a title, from its plugin or from here, and never two', () => {
        // Given - the checks of every plugin of the store, and the plugins it titles
        const untitled = SHIPPED.filter((name) => !PLUGINS.has(name));

        // Then - the rest are titled here, and nothing else is
        expect(SHIPPED.length).toBeGreaterThan(untitled.length);
        expect([...TITLES.keys()].toSorted()).toStrictEqual(untitled.toSorted());
    });
});
