import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { refused } from '../../service.ts';
import type { Service } from '../../service.ts';
import { inCell, listingRun } from './linux/cell.ts';
import type { Declared } from './linux/cell.ts';
import { realFolder } from './linux/folder.ts';
import { contracted, markedMacos } from './macos/contract.ts';
import type { Contracted } from './macos/contract.ts';

// value: what a chain of a cell specification is handed: folders on the cell's real file system, its own.
export interface CellHandle {
    readonly folder: (name: string) => string;
}

// value: the file a listing run leaves in its folder: the cell the specification declares, which the router enters
// once per name.
const declarationFile = 'declaration.json';

// value: the environment the cell's process stands in, as `env -0` says it: what a program a chain runs in the cell
// is started with, and nothing of the host that entered it but what the cell kept.
function environment(): Readonly<Record<string, string>> {
    return Object.fromEntries(
        Bun.spawnSync(['/usr/bin/env', '-0'])
            .stdout.toString()
            .split('\0')
            .filter((pair) => pair.includes('='))
            .map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]),
    );
}

// invariant: a cell is entered by the router before the runner starts, one per test name, so the service never opens
// one: it checks the process stands in a cell, refuses a second chain in it, and hands folders of the cell. In a
// listing run it leaves its declaration for the router and starts nothing.
export function cell(declaration: Declared = {}): Service<CellHandle> {
    if (listingRun()) {
        writeFileSync(declarationFile, JSON.stringify(declaration));
    }
    let chains = 0;
    return {
        end: () => undefined,
        start: () => {
            if (!inCell()) {
                throw refused(
                    'a chain of a cell specification runs in a cell the router entered, and this process stands in none: run it by `make real` on a marked Linux guest; `make test` routes it there',
                );
            }
            chains += 1;
            if (chains > 1) {
                throw refused(
                    'a second chain in one cell: the router enters one cell per test, and each test starts one chain',
                );
            }
            return {
                env: environment(),
                handle: { folder: (name) => realFolder(mkdtempSync(join('/tmp', `${name}-`))) },
                reset: () => undefined,
            };
        },
        tier: 'cell',
    };
}

// invariant: a contract chain runs in the marked macOS VM alone, under the convention: a folder of its own, a keychain
// file never in the search list, a launchd label under the run's token; its end removes all of them and holds the
// search list to what it was before the chain. `make mac-real` sweeps what a killed run left.
export function contract(): Service<Contracted> {
    return {
        end: () => undefined,
        start: () => {
            if (!markedMacos()) {
                throw refused(
                    'a chain of a contract specification runs in the marked macOS VM, and this host is not it: run it by `make mac-real` there; `make test` routes it there',
                );
            }
            const handle = contracted();
            return { handle, reset: handle.sweep };
        },
        tier: 'contract',
    };
}

// value: the declaration a listing run left in its folder, read and removed by the router.
export function declarationIn(folder: string): Declared {
    const file = join(folder, declarationFile);
    if (!existsSync(file)) {
        return {};
    }
    const read: unknown = JSON.parse(readFileSync(file, 'utf8'));
    rmSync(file, { force: true });
    return isDeclared(read) ? read : {};
}

function isDeclared(value: unknown): value is Declared {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
