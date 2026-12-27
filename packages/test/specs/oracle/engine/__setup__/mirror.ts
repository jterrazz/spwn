import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { saved } from '../../../../double/src/bin.ts';
import { text } from '../../../../double/src/case.ts';
import { root } from '../../../../double/src/programs/tart/machines.ts';

// value: the folder an engine keeps its own machines in, under the home it runs in, which it hands its `tart` as
// TART_HOME, as packages/core/machine/hypervisor/internal/infrastructure/tart/home.go draws it.

export const machinesOfTheEngine = '.local/share/spwn-next/vms';

function field(read: unknown, key: string): unknown {
    return typeof read === 'object' && read !== null
        ? Object.getOwnPropertyDescriptor(read, key)?.value
        : undefined;
}

// invariant: the engine reads a guest's files in its own folder of machines itself, as the real `tart` leaves them on
// the disk; so after each run of the system's `tart` in a bin the guests of the bin's state are written there, each
// at 0700 with its files at 0600, and a guest the state no longer holds is removed. The state stays the one truth: the
// disk is only what the engine reads of it.

export function mirrored(folder: string): void {
    const read: unknown = JSON.parse(readFileSync(join(folder, saved), 'utf8'));
    const state = field(read, 'state');
    const prefix = `${text(field(state, 'home'))}/${root}`;
    const files = field(state, 'files');
    const guests = join(folder, 'home', machinesOfTheEngine, 'vms');
    mkdirSync(guests, { mode: 0o700, recursive: true });
    const kept = new Set<string>();
    for (const [path, content] of Object.entries(
        typeof files === 'object' && files !== null ? files : {},
    )) {
        if (path.startsWith(prefix)) {
            const at = join(guests, path.slice(prefix.length));
            kept.add(path.slice(prefix.length).split('/')[0] ?? '');
            mkdirSync(join(at, '..'), { mode: 0o700, recursive: true });
            writeFileSync(at, text(content), { mode: 0o600 });
        }
    }
    for (const guest of readdirSync(guests).filter((name) => !kept.has(name))) {
        rmSync(join(guests, guest), { force: true, recursive: true });
    }
}
