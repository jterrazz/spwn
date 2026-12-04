import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// invariant: a call a brick publishes is a line `- <call>` of the list `calls:` under its `publishes:`, as brick.yaml
// writes it; a list written any other way publishes nothing here, so a row it alone would hold is reported stale.
const publishedCalls = /^publishes:\n(?:[ \t]+.*\n)*?[ \t]+calls:\n(?<calls>(?:[ \t]+- .+\n)+)/mu;

// value: the calls one brick.yaml publishes.
export function publishedOf(manifest: string): readonly string[] {
    const calls = publishedCalls.exec(manifest)?.groups?.calls ?? '';
    return Array.from(calls.matchAll(/- (?<call>\S+)/gu), (found) => found.groups?.call ?? '');
}

// value: every brick.yaml below a folder, never through a link nor into the installed packages.
function manifests(folder: string): readonly string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name);
        if (entry.isDirectory() && entry.name !== 'node_modules') {
            return manifests(path);
        }
        return entry.isFile() && entry.name === 'brick.yaml' ? [path] : [];
    });
}

// value: every call the bricks of the core publish, read from each brick.yaml below `core/`.
export function published(root: string): readonly string[] {
    return manifests(join(root, 'core'))
        .flatMap((path) => publishedOf(readFileSync(path, 'utf8')))
        .toSorted();
}
