import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// value: the oracle's module from the root, where the Go of a zone stood at the zone's own path; the Go is deleted
// from the tree and kept by the tag `legacy-go`, where each of these paths still reads.
export const oracle = '__legacy__/go';

// value: what the ledgers of the port read of the deleted Go, frozen from the tree the tag `legacy-go` keeps: one line
// `<path>:<line>` for each line of a Go file of the oracle that is its `package` clause, a `func Test…`, a
// `//go:build`, a call declared (`Name: "x.y"`), or the recording its recorder writes and each call it asks.
export const oracleIndex = 'specs/port/oracle.index';

// value: the one place a proof of the port names where a file of the Go oracle stands.
export function oracleFile(pathInTheRework: string): string {
    return `${oracle}/${pathInTheRework}`;
}

function frozenOf(root: string): ReadonlyMap<string, string> {
    const file = join(root, oracleIndex);
    const read = new Map<string, string[]>();
    if (!existsSync(file)) {
        return new Map();
    }
    for (const line of readFileSync(file, 'utf8').split('\n')) {
        const at = line.indexOf(':');
        if (at > 0) {
            const path = line.slice(0, at);
            read.set(path, [...(read.get(path) ?? []), line.slice(at + 1)]);
        }
    }
    return new Map([...read].map(([path, lines]) => [path, `${lines.join('\n')}\n`]));
}

// invariant: a file of the oracle is read from the tree while a tree holds it, a fixture's own included, and from the
// frozen index once the Go is gone: the same lines at the same path, so every reader of a Go test, a build line or a
// call finds what it found in the file.
export function oracleText(root: string, path: string): string | undefined {
    const file = join(root, path);
    if (existsSync(file)) {
        return readFileSync(file, 'utf8');
    }
    return path.startsWith(`${oracle}/`) ? frozenOf(root).get(path) : undefined;
}

// value: the files of the oracle under a folder, from the tree while it holds the folder, else from the frozen index;
// nothing when neither holds it.
export function oracleFiles(root: string, folder: string): readonly string[] | undefined {
    const onDisk = join(root, folder);
    if (existsSync(onDisk) && statSync(onDisk).isDirectory()) {
        return undefined;
    }
    const found = [...frozenOf(root).keys()].filter((one) => one.startsWith(`${folder}/`));
    return found.length === 0 ? undefined : found.toSorted();
}

// invariant: the brick of a file is the nearest folder above it, inside the zone, that holds a `brick.yaml`, or the zone
// when none does; a file of the oracle is read at the same path from the root of the rework, so a Go test and the
// TypeScript twin of it belong to one brick whatever folder of it each stands in.
export function brickOf(zone: string, bricks: ReadonlySet<string>, path: string): string {
    const own = path.startsWith(`${oracle}/`) ? path.slice(oracle.length + 1) : path;
    for (let at = own.lastIndexOf('/'); at > zone.length; at = own.lastIndexOf('/', at - 1)) {
        const folder = own.slice(0, at);
        if (bricks.has(folder)) {
            return folder;
        }
    }
    return zone;
}
