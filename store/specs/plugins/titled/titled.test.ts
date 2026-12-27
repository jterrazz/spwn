import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { titles } from '../../../store.ts';

const store = join(import.meta.dirname, '../../../machines');

function parsed(text: string): Readonly<Record<string, unknown>> {
    const value: unknown = Bun.YAML.parse(text);
    return typeof value === 'object' && value !== null ? { ...value } : {};
}

function keyed(value: unknown): Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null ? { ...value } : {};
}

function listOf(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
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

    test('every check the store ships has one human name, its own or the one of the plugin named as it', () => {
        // Given - the checks each plugin of the store ships, and the names the store gives
        const { checks, plugins } = parsed(titles);
        const [byPlugin, named] = [keyed(checks), keyed(plugins)];
        const shipped = entriesOf('plugins').flatMap((plugin) => {
            const said = parsed(readFileSync(join(store, 'plugins', `${plugin}.yaml`), 'utf8'));
            return listOf(said.checks).map((check) => ({
                name: String(keyed(check).name),
                plugin,
            }));
        });

        // When - each is named as the Library names it
        const names = shipped.map(
            ({ name, plugin }) => keyed(byPlugin[plugin])[name] ?? named[name],
        );
        const given = Object.entries(byPlugin).flatMap(([plugin, each]) =>
            Object.keys(keyed(each)).map((name) => `${plugin}: ${name}`),
        );

        // Then - none is left with its short name alone, no two share one, and no name is of a check nobody ships
        expect(shipped.filter((_one, at) => typeof names[at] !== 'string')).toStrictEqual([]);
        expect(new Set(names).size).toBe(names.length);
        const all = new Set(shipped.map(({ name, plugin }) => `${plugin}: ${name}`));
        expect(given.filter((one) => !all.has(one))).toStrictEqual([]);
    });

    test.each(entriesOf('packs'))('the pack %s says its own name', (name) => {
        // Given - the pack as the store carries it
        const pack = parsed(readFileSync(join(store, 'packs', `${name}.yaml`), 'utf8'));

        // Then - it has a name a person reads
        expect(pack.title).toMatch(/^[A-Z]/u);
    });
});
