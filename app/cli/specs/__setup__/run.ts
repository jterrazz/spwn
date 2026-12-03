import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

import { closed } from '../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../application/gateway/engine.ts';
import type { Message } from '../../application/gateway/output.ts';
import type { Question, Seat } from '../../application/gateway/terminal.ts';
import { Json } from '../../infrastructure/outbound/data/json.ts';
import { messages } from '../../infrastructure/outbound/terminal/messages.ts';
import { Drawn } from '../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../infrastructure/outbound/terminal/terminal.ts';
import { listed } from '../../infrastructure/outbound/terminal/listed.ts';

// value: a stream a proof reads back whole.
export class Written {
    said = '';

    write(text: string): void {
        this.said += text;
    }
}

// value: the sentences of the command line's own list, `messages.yaml`, for the program `spwn-next`.
export async function sayings(): Promise<Readonly<Record<string, Message>>> {
    return messages((await listed()).messages, 'spwn-next');
}

// value: a person at the terminal, or none: the answer they type, every input they were asked, and every file they
// were handed to edit or every program they ran, which ends with the status given.
export class Person implements Seat {
    readonly asked: string[] = [];
    readonly ran: string[] = [];
    readonly answer: string;
    readonly exits: number;
    readonly present: boolean;

    constructor(person: { readonly answer?: string; readonly exits?: number; readonly here?: boolean }) {
        this.answer = person.answer ?? '';
        this.exits = person.exits ?? 0;
        this.present = person.here ?? false;
    }

    here(): boolean {
        return this.present;
    }

    async ask(input: Input): Promise<string> {
        this.asked.push(`${input.name}: ${input.help}`);
        return await Promise.resolve(this.answer);
    }

    async edit(_context: Context, editor: string, file: string): Promise<number> {
        this.ran.push(`${editor} ${file}`);
        return await Promise.resolve(this.exits);
    }

    async session(_context: Context, program: string, args: readonly string[]): Promise<number> {
        this.ran.push(`${program} ${args.join('|')}`);
        return await Promise.resolve(this.exits);
    }
}

// value: an engine that answers every question with one error.
export function refusing(error: unknown): Engine {
    return {
        ask: async () => {
            await Promise.reject(error);
        },
    };
}

// value: an engine that answers every command with the words it was asked, as words or as the document of a call,
// and keeps the words.
export function echo(asked: string[][], call = ''): Engine {
    return {
        ask: async (_context, words, each) => {
            asked.push([...words]);
            each(
                call === ''
                    ? { call: '', document: undefined, words: `${words.join(' ')}\n` }
                    : { call, document: words.join(' '), words: '' },
            );
            await Promise.resolve();
        },
    };
}

// value: an engine that keeps what it is asked, then says it is closed.
export function closedKeeping(asked: string[][]): Engine {
    return {
        ask: async (_context, words) => {
            asked.push([...words]);
            await Promise.reject(closed);
        },
    };
}

// value: the call `init` names in these proofs, the refusal of a Mac with no name, and the question that answers it,
// as the core hands them for its own.
export const initCall = 'example.init';
export const unnamed = new Mode({
    code: 'example.unnamed',
    repair: 'give it one with --name',
    type: refused,
    when: 'this Mac has no name yet',
});
export const question: Question = { call: initCall, input: 'name', refused: unnamed };

// value: an engine whose Mac has no name, which refuses `init` with none given, and answers every other command with
// its words.
export function unnamedMac(asked: string[][]): Engine {
    return {
        ask: async (_context, words, each: (answer: Answer) => void) => {
            asked.push([...words]);
            if (words[0] === 'init' && !words.includes('--name')) {
                throw unnamed.of('');
            }
            each({ call: '', document: undefined, words: `${words.join(' ')}\n` });
            await Promise.resolve();
        },
    };
}

// value: the output of a command line drawn for a reader of its streams, and the data beside it, on two streams a
// proof reads back.
export function drawn(
    said: Readonly<Record<string, Message>>,
    reader: Reader,
): { readonly data: Json; readonly drawn: Drawn; readonly errors: Written; readonly out: Written } {
    const out = new Written();
    const errors = new Written();
    const data = new Json(out);
    return {
        data,
        drawn: new Drawn({ answers: reader, data, err: errors, out, refusals: reader, said }),
        errors,
        out,
    };
}
