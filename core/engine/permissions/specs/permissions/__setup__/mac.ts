import { readFileSync } from 'node:fs';

import type { Handler } from '../../../../../kernel/call/call.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Told } from '../../../composition.ts';
import { Runner } from './runner.adapter.ts';

export const pane = 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork';

// value: what a window tells the engine, as a proof says it: a word per permission, or a failure.
export function told(words: Readonly<Record<string, string>> = {}, fails?: Error): Told {
    return {
        told: async () => {
            if (fails !== undefined) {
                throw fails;
            }
            return await Promise.resolve(new Map(Object.entries(words)));
        },
    };
}

// value: a Mac whose `open` answers as a proof says, behind the door of the system port.
export function mac(exit: number): Runner {
    return new Runner({ '/usr/bin/open': { exits: exit, fails: 'LSOpenURLsWithRole() failed' } });
}

export async function run(
    calls: readonly Handler[],
    ...args: readonly string[]
): Promise<readonly [exit: number, answered: string, refused: string]> {
    return await new Program({ calls, name: 'spwn' }).told(background(), args);
}

// value: one row of the list, as the wire carries it.
export type Row = {
    readonly ask: string;
    readonly name: string;
    readonly state: string;
    readonly unread: string;
};

function text(value: unknown, key: string): string {
    if (typeof value !== 'object' || value === null) {
        return '';
    }
    const held: unknown = Object.entries(value).find(([name]) => name === key)?.[1];
    return typeof held === 'string' ? held : '';
}

function listOf(value: unknown, key: string): readonly unknown[] {
    if (typeof value !== 'object' || value === null) {
        return [];
    }
    const held: unknown = Object.entries(value).find(([name]) => name === key)?.[1];
    return Array.isArray(held) ? held : [];
}

// value: the rows of a list, as the wire carries them.
export function rows(answered: string): readonly Row[] {
    return listOf(JSON.parse(answered), 'permissions').map((one) => ({
        ask: text(one, 'ask'),
        name: text(one, 'name'),
        state: text(one, 'state'),
        unread: text(one, 'unread'),
    }));
}

// value: the rows whose reason and state disagree: only a row not read carries why.
export function unexplained(listed: readonly Row[]): readonly string[] {
    return listed
        .filter((one) => (one.state === 'not-read') !== (one.unread !== ''))
        .map((one) => one.name);
}

export function states(answered: string): Readonly<Record<string, string>> {
    return Object.fromEntries(rows(answered).map((one) => [one.name, one.state]));
}

// value: the words a plugin's manifest may need in its machine, read from the schema the manifest is held to.
export function pluginWords(path: URL): readonly string[] {
    const schema: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const properties = listOrRecord(schema, 'properties');
    const permissions = listOrRecord(properties, 'permissions');
    const items = listOrRecord(permissions, 'items');
    return listOf(items, 'enum').filter((one) => typeof one === 'string');
}

function listOrRecord(value: unknown, key: string): unknown {
    if (typeof value !== 'object' || value === null) {
        return undefined;
    }
    return Object.entries(value).find(([name]) => name === key)?.[1];
}
