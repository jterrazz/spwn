import { fieldOf, read, shipped } from './parts.ts';

// invariant: pnpm puts its own tools in the first YAML document. The workspace graph is in the last one.
const documents: unknown = Bun.YAML.parse(read('pnpm-lock.yaml'));
const lock: unknown = Array.isArray(documents) ? documents.at(-1) : documents;
const under = (from: unknown, ...keys: readonly string[]): unknown => {
    const [key, ...left] = keys;
    return key === undefined ? from : under(fieldOf(from, key), ...left);
};
const needs = (held: unknown, kind: string) =>
    Object.entries(fieldOf(held, kind) ?? {}).map(([name, one]) => {
        const version = typeof one === 'string' ? one : under(one, 'version');
        return `${name}@${String(version)}`;
    });
function closure(from: readonly string[]): readonly string[] {
    const held = new Set<string>();
    const left = from.filter((key) => !key.includes('@link:'));
    for (let key = left.pop(); key !== undefined; key = left.pop()) {
        if (!held.has(key)) {
            held.add(key);
            left.push(...needs(under(lock, 'snapshots', key), 'dependencies'));
        }
    }
    return [...held];
}
export const bare = (key: string) => key.replace(/\(.*$/u, '').replace(/@(?=\d)/u, ' ');
const direct = shipped.flatMap((folder) => needs(under(lock, 'importers', folder), 'dependencies'));
export const taken = closure(direct);
export const optional = closure(
    taken.flatMap((key) => needs(under(lock, 'snapshots', key), 'optionalDependencies')),
);
