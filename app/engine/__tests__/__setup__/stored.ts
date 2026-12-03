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

// value: the module of the store as one constant, which `make fix` formats with no value changed.
export function emit(): string {
    return `// value: the store the engine carries, each file by its path in base64, written by \`make generate\` from store/.\nexport const embedded: Readonly<Record<string, string>> = ${JSON.stringify(walked(folder))};\n`;
}
