import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { titles } from '../../../store.ts';

const store = join(import.meta.dirname, '../../..');

function parsed(text: string): Readonly<Record<string, unknown>> {
    const value: unknown = Bun.YAML.parse(text);
    return typeof value === 'object' && value !== null ? { ...value } : {};
}

function entriesOf(kind: string): readonly string[] {
    return readdirSync(join(store, kind))
        .filter((file) => file.endsWith('.yaml'))
        .map((file) => file.slice(0, -'.yaml'.length))
        .toSorted();
}

describe('titled', () => {
    test('every plugin of the store has one human name, kept out of the file its install is held to', () => {
        // Given - the plugins the store carries, and the names it gives
        const plugins = entriesOf('plugins');
        const named = parsed(titles).plugins;
        const names = typeof named === 'object' && named !== null ? { ...named } : {};

        // Then - each plugin is named once, no name is shared, and no plugin's own file changes for a name
        expect(Object.keys(names).toSorted()).toStrictEqual([...plugins]);
        expect(new Set(Object.values(names)).size).toBe(plugins.length);
        expect(
            plugins.filter(
                (name) =>
                    'title' in parsed(readFileSync(join(store, 'plugins', `${name}.yaml`), 'utf8')),
            ),
        ).toStrictEqual([]);
    });

    test.each(entriesOf('packs'))('the pack %s says its own name', (name) => {
        // Given - the pack as the store carries it
        const pack = parsed(readFileSync(join(store, 'packs', `${name}.yaml`), 'utf8'));

        // Then - it has a name a person reads
        expect(pack.title).toMatch(/^[A-Z]/u);
    });
});
