import { createHash } from 'node:crypto';

import type { Files } from '../../../__setup__/files.ts';
import { fieldOf, keysOf, textOf } from '../fields.ts';
import type { Fields } from '../fields.ts';

// value: the file that names each patched dependency: its name, its exact version, the sha256 of its patch file, the
// record that accepted it and the amendment of the plan.
export const patchedFile = 'specs/architecture/patched.txt';

// value: a line of the file: the version is an exact one of semver (a range, a tag or a url is no version), and the sha
// the lower-case hex of a sha256.
const shape =
    /^(?<name>\S+) (?<version>\d+\.\d+\.\d+(?:-[\dA-Za-z.-]+)?(?:\+[\dA-Za-z.-]+)?) (?<sha>[\da-f]{64}) ADR-\d+ \d+$/u;

interface Named {
    readonly name: string;
    readonly number: number;
    readonly sha: string;
    readonly version: string;
}

function readLines(text: string): {
    readonly named: readonly Named[];
    readonly refused: readonly string[];
} {
    const named: Named[] = [];
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        const found = shape.exec(line);
        if (line.trim() === '') {
            continue;
        }
        if (found?.groups === undefined) {
            refused.push(
                `${patchedFile}:${String(index + 1)}: \`${line}\` is no \`<name> <exact version> <sha256> <ADR-NNN> <amendment>\``,
            );
            continue;
        }
        const { name = '', sha = '', version = '' } = found.groups;
        named.push({ name, number: index + 1, sha, version });
    }
    return { named, refused };
}

function keyOf(key: string): { readonly name: string; readonly version: string } {
    const at = key.lastIndexOf('@');
    return at > 0
        ? { name: key.slice(0, at), version: key.slice(at + 1) }
        : { name: key, version: '' };
}

function sumOf(files: Files, path: string): string | undefined {
    const text = files.read(path);
    return text === undefined ? undefined : createHash('sha256').update(text).digest('hex');
}

// invariant: a patched dependency of pnpm is a library replaced, refused, unless a line of `patched.txt` names it with
// its exact version and the sha256 of the patch file it carries: a patch changed, a version moved, a line of fewer than
// five fields or a line that patches nothing is refused until the file is rewritten, and the file rises by a line alone.
export function patchedRefusals(
    files: Files,
    declared: Fields,
    replaces: string,
): readonly string[] {
    const { named, refused } = readLines(files.read(patchedFile) ?? '');
    const keys = keysOf(declared.patchedDependencies);
    const against = keys.flatMap((key) => {
        const { name, version } = keyOf(key);
        const line = named.find((one) => one.name === name && one.version === version);
        const path = textOf(fieldOf(declared.patchedDependencies, key));
        const sum = sumOf(files, path);
        if (line === undefined) {
            return [
                `pnpm-workspace.yaml: patchedDependencies ${key}: ${patchedFile} names no ${name} at ${version}: ${replaces}`,
            ];
        }
        if (sum === undefined) {
            return [
                `pnpm-workspace.yaml: patchedDependencies ${key}: the patch ${path} is not in the tree`,
            ];
        }
        return sum === line.sha
            ? []
            : [
                  `pnpm-workspace.yaml: patchedDependencies ${key}: the patch ${path} has sha256 ${sum}, and ${patchedFile} names ${line.sha}`,
              ];
    });
    const stale = named
        .filter((one) => !keys.includes(`${one.name}@${one.version}`))
        .map(
            (one) =>
                `${patchedFile}:${String(one.number)}: names ${one.name} at ${one.version}, which pnpm-workspace.yaml does not patch`,
        );
    return [...refused, ...against, ...stale];
}
