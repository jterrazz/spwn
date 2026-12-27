import { isDeepStrictEqual } from 'node:util';

import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Answered } from './reading.ts';

const limit = 65_536;
const encoder = new TextEncoder();

function large(text: string): boolean {
    return text.length > limit || encoder.encode(text).length > limit;
}

function clean(path: string): boolean {
    return path
        .split('/')
        .every(
            (word) => word !== '' && word !== '.' && word !== '..' && !/[\p{Cc}\p{Cf}]/u.test(word),
        );
}

// invariant: expand only a declared home-relative executable on the machine that runs it.
// Neither the path nor any argument goes through a shell.
export async function readTool(
    context: Context,
    machine: Machine,
    words: readonly string[],
): Promise<Answered> {
    const [program = '', ...args] = words;
    if (!program.startsWith('~/')) {
        return await machine.run(context, ...words);
    }
    const file = program.slice(2);
    if (!clean(file)) {
        throw new Error('inaccessible home tool path');
    }
    const answer = await machine.run(context, '/usr/bin/printenv', 'HOME');
    const home = answer.output.replace(/\r?\n$/u, '');
    if (answer.exit !== 0 || large(home) || !home.startsWith('/') || !clean(home.slice(1))) {
        throw new Error('home tool location is inaccessible');
    }
    return await machine.run(context, `${home}/${file}`, ...args);
}

function structured(text: string): unknown {
    const first = text.trimStart()[0];
    if (first !== '{' && first !== '[') {
        return;
    }
    try {
        return JSON.parse(text);
    } catch {
        return;
    }
}

export function matched(
    answer: Answered | undefined,
    values: Readonly<Record<string, string>>,
): string | undefined {
    if (answer === undefined || large(answer.output)) {
        return;
    }
    const result = answer.exit === 0 ? structured(answer.output) : undefined;
    for (const [name, text] of Object.entries(values)) {
        if (large(text)) {
            continue;
        }
        const expected = structured(text);
        if (
            expected === undefined
                ? answer.output.includes(text)
                : isDeepStrictEqual(expected, result)
        ) {
            return name;
        }
    }
    return;
}

export function problem(
    words: readonly string[],
    answer: Answered | undefined,
    mismatch: boolean,
): string | undefined {
    if (answer === undefined) {
        return;
    }
    const [tool = 'tool'] = words;
    if (large(answer.output)) {
        return `${tool} output is too large to check`;
    }
    if (answer.exit === 126) {
        return `${tool} is inaccessible`;
    }
    if (answer.exit === 127) {
        return `${tool} is absent`;
    }
    if (answer.exit !== 0 && !mismatch) {
        return `${tool} failed (exit ${String(answer.exit)})`;
    }
    return;
}
