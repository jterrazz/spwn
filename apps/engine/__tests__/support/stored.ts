import { carried, domains } from '@spwn/store';
import {
    existsSync,
    lstatSync,
    readdirSync,
    readFileSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the folder of the store the engine carries, and the module written from it beside the engine, which
// `engine.bin.ts` hands the program.
export const folder = fileURLToPath(new URL('../../../../store/', import.meta.url));

function kept(path: string): boolean {
    try {
        carried(path);
        return true;
    } catch {
        return false;
    }
}

// invariant: the store as the engine carries it, read from a folder at generation time: every file below a folder of a
// kind, by its kind and its path below it, as its bytes in base64, a path the store does not carry (a hidden step, a folder of
// no kind) left out. A link, or anything that is no file and no folder, refuses it, as `go:embed` refuses an irregular
// file; the kinds and the domain each is in are the ones of `domains`.
export function walked(root: string): Readonly<Record<string, string>> {
    const files: Record<string, string> = {};
    const walk = (path: string): void => {
        const at = join(root, domains.get(path.split('/')[0] ?? '') ?? '', path);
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
    for (const kind of [...domains.keys()].toSorted()) {
        if (existsSync(join(root, domains.get(kind) ?? '', kind))) {
            walk(kind);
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

// invariant: split at directory and plugin initial boundaries so additions stay local.
// Each entry takes at most two lines. Even a single large plugin can span pages.
const boundaries = ['plugins/', 'plugins/g', 'plugins/n', 'plugins/t', 'templates/'];
const capacity = 100;

export function emit(root = folder): Readonly<Record<string, string>> {
    const pages = new Map<string, string[]>();
    let group = 0;
    let count = 0;
    for (const [path, base64] of Object.entries(walked(root))) {
        while (group < boundaries.length && path >= (boundaries[group] ?? '')) {
            group++;
            count = 0;
        }
        const page = String(Math.floor(count / capacity)).padStart(3, '0');
        const name = `part${String(group)}_${page}`;
        const entries = pages.get(name) ?? [];
        entries.push(entry(path, base64));
        pages.set(name, entries);
        count++;
    }
    const header =
        '// value: the store the engine carries, each file by its path in base64, written by `make generate` from store/.';
    const modules: Record<string, string> = {};
    const imports: string[] = [];
    const spreads: string[] = [];
    for (const [name, entries] of pages) {
        const file = `stored-${name.replace('_', '-')}.generated.ts`;
        modules[file] = [
            header,
            `export const ${name}: Readonly<Record<string, string>> = {`,
            ...entries,
            '};',
            '',
        ].join('\n');
        imports.push(`import { ${name} } from './${file}';`);
        spreads.push(`    ...${name},`);
    }
    modules['stored.generated.ts'] = [
        ...imports,
        '',
        header,
        'export const embedded: Readonly<Record<string, string>> = {',
        ...spreads,
        '};',
        '',
    ].join('\n');
    return modules;
}

export function writeStore(): void {
    const engine = fileURLToPath(new URL('../../', import.meta.url));
    const modules = emit();
    for (const [file, source] of Object.entries(modules)) {
        writeFileSync(join(engine, file), source);
    }
    for (const file of readdirSync(engine)) {
        if (/^stored-part\d+-\d+\.generated\.ts$/u.test(file) && !Object.hasOwn(modules, file)) {
            unlinkSync(join(engine, file));
        }
    }
}
