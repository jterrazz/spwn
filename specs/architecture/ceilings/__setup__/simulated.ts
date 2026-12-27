import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dir, '../../../..');

// value: the folder of the model of a system and of its programs.
const doubles = join(root, 'packages/test/double/src/');

// value: the files of the proofs, where a program written out, by its first line, stands for a real one.
const proofs = /\/(?:specs|__tests__|__setup__|__fixtures__)\//u;
const written = /['"`]#!\//u;

function standsIn(file: string): boolean {
    return (
        file.startsWith(doubles) || (proofs.test(file) && written.test(readFileSync(file, 'utf8')))
    );
}

// value: the reader of a window's file; read as classic JSX, since Bun 1.4 refuses to scan a key after a spread otherwise.
const marked = new Bun.Transpiler({
    loader: 'tsx',
    tsconfig: { compilerOptions: { jsx: 'react' } },
});
const typed = new Bun.Transpiler({ loader: 'ts' });

// value: the files of the repository a file loads, a type alone left out.
function loaded(file: string): readonly string[] {
    const read = file.endsWith('.tsx') ? marked : typed;
    return read.scanImports(readFileSync(file, 'utf8')).flatMap(({ path }) => {
        if (!path.startsWith('.') && !path.startsWith('@spwn/')) {
            return [];
        }
        // invariant: the door is built for the system of the computer alone, so the other's is not there to be found.
        if (path.endsWith('.door')) {
            return [];
        }
        const found = Bun.resolveSync(path, dirname(file));
        return /\.tsx?$/u.test(found) ? [found] : [];
    });
}

// value: whether a proof reaches a simulated program: the model, or a program a proof writes in the place of a real one,
// in the file or in what it loads, however far.
function simulated(file: string, seen: Map<string, readonly string[]>): boolean {
    const met = new Set<string>();
    const next = [file];
    for (let one = next.pop(); one !== undefined; one = next.pop()) {
        if (standsIn(one)) {
            return true;
        }
        if (!met.has(one)) {
            met.add(one);
            const loads = seen.get(one) ?? loaded(one);
            seen.set(one, loads);
            next.push(...loads);
        }
    }
    return false;
}

type Share = { readonly of: number; readonly on: number };

// value: the test files of each part of the repository, and how many of them rest on simulated programs. The proofs of
// the simulated programs themselves are left out: they prove the model, not Spwn.
function shares(files: readonly string[]): ReadonlyMap<string, Share> {
    const seen = new Map<string, readonly string[]>();
    const parts = new Map<string, Share>();
    for (const file of files) {
        const part = file.split('/', file.startsWith('packages/') ? 2 : 1).join('/');
        if (
            !/\.(?:spec|test)\.tsx?$/u.test(file) ||
            ['packages/test', '__drafts__'].includes(part)
        ) {
            continue;
        }
        const { of, on } = parts.get(part) ?? { of: 0, on: 0 };
        parts.set(part, { of: of + 1, on: on + (simulated(join(root, file), seen) ? 1 : 0) });
    }
    return parts;
}

// value: the share of every part together, in a whole number of a hundred.
function percent(parts: ReadonlyMap<string, Share>): number {
    const every = [...parts.values()];
    const on = every.reduce((sum, one) => sum + one.on, 0);
    const of = every.reduce((sum, one) => sum + one.of, 0);
    return Math.round((100 * on) / of);
}

// value: the names of a test file.
const named = ['*.test.ts', '*.test.tsx', '*.spec.ts', '*.spec.tsx'];

// value: every test file git holds or would hold.
function testFiles(): readonly string[] {
    const listed = Bun.spawnSync(
        ['git', 'ls-files', '--cached', '--others', '--exclude-standard', '--', ...named],
        { cwd: root },
    );
    return [...new Set(listed.stdout.toString().split('\n').filter(Boolean))].toSorted();
}

// value: the test files named, or every one of the repository when none is.
const asked = process.argv.slice(2);
const parts = shares(asked.length > 0 ? asked : testFiles());
for (const [part, { of, on }] of parts) {
    process.stdout.write(`${part}: ${String(on)} of ${String(of)}\n`);
}
process.stdout.write(`all: ${String(percent(parts))} in 100 test files\n`);
