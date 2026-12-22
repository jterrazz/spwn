import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const source = resolve(import.meta.dirname, 'guard.c');
const compiler = 'cc';

// value: the guard a run of the proofs starts its programs under (`guard.c`), built at the path given and placed whole,
// so two runs side by side each find one. Only the kernel of Linux offers what it asks: none anywhere else.
export function guardAt(path: string): string | undefined {
    if (process.platform !== 'linux') {
        return undefined;
    }
    const made = `${path}.${String(process.pid)}`;
    mkdirSync(dirname(path), { recursive: true });
    execFileSync(compiler, ['-O2', '-Wall', '-Werror', source, '-o', made], { stdio: 'inherit' });
    renameSync(made, path);
    return path;
}
