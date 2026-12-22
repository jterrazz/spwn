import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

const list = 'packages/test/route/reach.txt';
const folders = ['/usr/bin', '/bin'];

// value: the programs of `reach.txt`, a name where the computer keeps it, by the path it is asked by and the one its
// links end at, or a folder by its path; then the folders the proofs write in.
export function reached(own: readonly string[]): string {
    const written = readFileSync(resolve(import.meta.dir, 'reach.txt'), 'utf8')
        .split('\n')
        .filter((line) => line !== '');
    const programs = written
        .filter((line) => !line.endsWith('/'))
        .flatMap((name) =>
            folders
                .map((folder) => join(folder, name))
                .flatMap((path) => (existsSync(path) ? [path, realpathSync(path)] : [])),
        );
    const whole = [
        ...written.filter((line) => line.endsWith('/')),
        ...own.map((folder) => `${realpathSync(folder)}/`),
    ];
    return `${[...new Set([...programs, ...whole])].join('\n')}\n`;
}

// value: what a run is told of the programs the guard refused, each once by its path with the first process that
// asked it; nothing when none was.
export function refusals(record: string): readonly string[] {
    const asked = new Map<string, string>();
    for (const line of record.split('\n').filter((one) => one !== '')) {
        const [path = '', by = ''] = line.split(' asked by ', 2);
        asked.set(path, asked.get(path) ?? by);
    }
    return asked.size === 0
        ? []
        : [
              `the proofs started a program of this computer that ${list} does not name:`,
              ...[...asked].map(([path, by]) => `${path} asked by ${by.trim()}`),
              'Put a double of it on the PATH of the proof, or prove it in a cell (`make real`).',
          ];
}
