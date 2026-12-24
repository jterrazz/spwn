import { readdirSync } from 'node:fs';

import type { Folder } from './data.ts';

// value: the folders a host keeps its programs in, every name of which a bin shadows, so a program run by its name
// finds the bin's emulated or its refusal, never the host's own.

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

// value: the stand-ins proofs may declare, one program a line of the package's `declared.txt`, a list whose ceiling
// only falls, and that list by the path a refusal names.

export interface Declaring {
    readonly list: string;
    readonly names: readonly string[];
}

export const undeclaring: Declaring = { list: 'declared.txt', names: [] };

export function declaring(data: Folder): Declaring {
    return {
        list: `${data.path}/declared.txt`,
        names: (data.files['declared.txt'] ?? '')
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line !== ''),
    };
}
