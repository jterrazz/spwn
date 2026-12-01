import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { World } from '../core/core.js';
import { released } from '../core/extension/extension.js';
import type { Asked, Machine, Ran } from '../core/extension/extension.js';

export function folder(): string {
    return realpathSync(mkdtempSync(path.join(tmpdir(), 'spike-bun-')));
}

// value: the host of the recording: the released Spwn's two machines, and the opening of its jobs' labels.
export function replaced(at: string): World {
    return {
        labels: ['com.jterrazz.spwn'],
        machines: { dev: 'running', lab: 'stopped' },
        room: { folder: at, home: at },
    };
}

export function bare(at: string): World {
    return { labels: [], machines: {}, room: { folder: at, home: at } };
}

export type Fake = Machine & { readonly files: Map<string, string>; readonly ran: string[][] };

// value: a machine that answers what it is told to, and keeps every line it was asked.
export function machine(listed: string, labels: readonly string[] = []): Fake {
    const files = new Map<string, string>();
    const ran: string[][] = [];
    return {
        files,
        installed: async (at: string): Promise<boolean> =>
            await Promise.resolve(at === '/usr/bin/true'),
        name: 'dev',
        ran,
        read: async (_folder: string, name: string): Promise<Uint8Array> => {
            const held = files.get(name);
            return held === undefined
                ? await Promise.reject(new Error('no file'))
                : await Promise.resolve(new TextEncoder().encode(held));
        },
        released: () => released(labels, labels.length > 0),
        remove: async (_folder: string, name: string): Promise<void> => {
            files.delete(name);
            return await Promise.resolve();
        },
        run: async (_asked: Asked, ...command: string[]): Promise<Ran> => {
            ran.push(command);
            if (command.join(' ') === 'launchctl list') {
                return await Promise.resolve({ exit: 0, output: listed });
            }
            return await Promise.resolve({ exit: 0, output: command[0] === 'id' ? '501\n' : '' });
        },
    };
}
