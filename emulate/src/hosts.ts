import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { kitFolder } from './data.ts';

// value: the folders a host keeps its programs in, every name of which a world shadows, so a program run by its name
// finds the world's fake or its refusal, never the host's own.

const hostFolders = [
    '/usr/local/sbin',
    '/usr/local/bin',
    '/usr/sbin',
    '/usr/bin',
    '/sbin',
    '/bin',
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
];

export function hostNames(): Set<string> {
    const found = new Set<string>();
    for (const folder of hostFolders) {
        try {
            for (const name of readdirSync(folder)) {
                found.add(name);
            }
        } catch {
            continue;
        }
    }
    return found;
}

// value: the stand-ins proofs may declare, one program a line of `specs/systems/declared.txt`, a list T0-RATCHET caps.

export const declaredList = 'specs/systems/declared.txt';

export function declaredNames(): string[] {
    return readFileSync(join(kitFolder, 'declared.txt'), 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}
