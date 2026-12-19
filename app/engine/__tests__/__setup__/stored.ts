import { carried } from '@spwn/store';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the folder of the store the engine carries, and the module written from it beside the engine, which
// `engine.bin.ts` hands the program.
export const folder = fileURLToPath(new URL('../../../../store/', import.meta.url));
export const generated = fileURLToPath(new URL('../../stored.generated.ts', import.meta.url));

function kept(path: string): boolean {
    try {
        carried(path);
        return true;
    } catch {
        return false;
    }
}

// invariant: the store as the engine carries it, read from a folder at generation time, as the oracle's `go:embed`
// reads `store/store.go:24`'s folders: every file below a folder of a kind, by its path from the store, as its bytes in
// base64, a path the store does not carry (a hidden step, a folder of no kind) left out. A link, or anything that is no
// file and no folder, refuses it, as `go:embed` refuses an irregular file; the kinds are the ones `carried` names.
export function walked(root: string): Readonly<Record<string, string>> {
    const files: Record<string, string> = {};
    const walk = (path: string): void => {
        const at = join(root, path);
        const found = lstatSync(at);
        if (found.isDirectory()) {
            for (const name of readdirSync(at).toSorted()) {
                if (kept(`${path}/${name}`)) {
                    walk(`${path}/${name}`);
                }
            }
            return;
        }
        if (!found.isFile()) {
            throw new Error(
                `stored: ${path} is a link or no file, so the engine does not carry it`,
            );
        }
        files[path] = readFileSync(at).toString('base64');
    };
    for (const name of readdirSync(root).toSorted()) {
        if (kept(`${name}/x`)) {
            walk(name);
        }
    }
    return files;
}

// value: the widest line the tree's formatter writes.
const width = 100;

// invariant: one file of the store as the formatter writes an entry of the constant: its path and its base64 on one
// line where they fit the width, else the base64 on a line of its own; a path holding a quote or a backslash is refused,
// since its written key would say another path than it.
function entry(path: string, base64: string): string {
    if (/['\\\p{Cc}]/u.test(path)) {
        throw new Error(`stored: ${JSON.stringify(path)} holds a quote or an escape`);
    }
    const line = `    '${path}': '${base64}',`;
    return line.length <= width ? line : `    '${path}':\n        '${base64}',`;
}

// invariant: the module of the store as one constant, written as the tree's formatter writes it, so `make generate`
// leaves a module `make fix` changes nothing of.
export function emit(): string {
    const entries = Object.entries(walked(folder)).map(([path, base64]) => entry(path, base64));
    return [
        '// value: the store the engine carries, each file by its path in base64, written by `make generate` from store/.',
        entries.length === 0
            ? 'export const embedded: Readonly<Record<string, string>> = {};'
            : [
                  'export const embedded: Readonly<Record<string, string>> = {',
                  ...entries,
                  '};',
              ].join('\n'),
        '',
    ].join('\n');
}
