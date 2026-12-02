import { join } from 'node:path';

import type { Kernel } from './ground.ts';
import type { Program } from './lives.ts';

export type Child = Extract<Awaited<ReturnType<Kernel['spawn']>>, { value: unknown }>['value'];
type Spawn = Parameters<Kernel['spawn']>[0];

// value: what a drawn program is started as, piped, from the run's folder `root`.
export function spawnOf(root: string, program: Program, session: boolean): Spawn {
    const piped = { session, streams: 'piped' } as const;
    switch (program) {
        case 'cat': {
            return { ...piped, args: [], environment: {}, program: '/bin/cat' };
        }
        case 'pair': {
            return {
                ...piped,
                args: ['-c', 'sleep 30 & sleep 30'],
                environment: { PATH: '/usr/bin:/bin' },
                program: '/bin/sh',
            };
        }
        case 'missing': {
            return { ...piped, args: [], environment: {}, program: join(root, 'missing') };
        }
        case 'unnamed': {
            return { ...piped, args: [], environment: { '': 'x' }, program: '/bin/cat' };
        }
    }
}

// value: the longest a child is waited for, or its output read back, before the run says it never came: never reached
// on a kernel that ends what it is asked to; a mutant that leaves a process alive is caught by it rather than hung.
export const patience = 10_000;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

async function bounded<T>(work: Promise<T>, ms: number): Promise<'late' | T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((resolve) => {
        timer = setTimeout(() => {
            resolve('late');
        }, ms);
    });
    try {
        return await Promise.race([work, late]);
    } finally {
        clearTimeout(timer);
    }
}

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    let text = '';
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        text += decoder.decode(chunk);
    }
    return text;
}

// value: a child waited for: its two streams read to their end and how it ended, or that it did not within the bound.
export async function waited(child: Child, ms: number): Promise<string> {
    const told = await bounded(
        Promise.all([drained(child.output), drained(child.errors), child.exited]),
        ms,
    );
    if (told === 'late') {
        return 'no end within the bound';
    }
    const [output, errors, exit] = told;
    const how = 'code' in exit ? `code ${String(exit.code)}` : `signal ${exit.signal}`;
    return `ended by ${how}, said ${JSON.stringify(output)}, errors ${JSON.stringify(errors)}`;
}

// value: what is written is read back whole before the next step, so no answer after it races the program's copy.
async function readBack(child: Child, length: number, ms: number): Promise<string> {
    let text = '';
    while (encoder.encode(text).length < length) {
        const chunk = await bounded(child.output(), ms);
        if (chunk === 'late' || chunk === undefined) {
            return `${JSON.stringify(text)} then ${chunk === 'late' ? 'nothing within the bound' : 'its end'}`;
        }
        text += decoder.decode(chunk);
    }
    return JSON.stringify(text);
}

// value: a text written to a child's input and read back from its output, or the number for why not.
export async function wrote(
    child: Child,
    text: string,
    ms: number,
): Promise<string | { readonly errno: number }> {
    const bytes = encoder.encode(text);
    const told = await child.write(bytes);
    if ('errno' in told) {
        return told;
    }
    const back = bytes.length === 0 ? '' : `, read back ${await readBack(child, bytes.length, ms)}`;
    return `wrote ${String(told.value)}${back}`;
}

// value: a child's input ended; a program that ended before it is no failure, as the runner's.
export async function ended(child: Child): Promise<string> {
    try {
        await child.end();
        return 'ended its input';
    } catch {
        return 'its input could not be ended';
    }
}
