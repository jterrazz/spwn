import type { Channel } from '@spwn/core/kernel/configuration/channels';
import { placeOf } from '@spwn/core/kernel/configuration/place';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

import type { Answer, Engine } from '../../../application/gateway/engine.ts';
import type { Message } from '../../../application/gateway/output.ts';
import type { Question } from '../../../application/gateway/terminal.ts';
import { Json } from '../../../infrastructure/outbound/data/json.ts';
import { listed } from '../../../infrastructure/outbound/terminal/listed.ts';
import { messages } from '../../../infrastructure/outbound/terminal/messages.ts';
import { Drawn } from '../../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

// value: a stream a proof reads back whole.
export class Written {
    said = '';

    write(text: string): void {
        this.said += text;
    }
}

// value: the sentences of the command line's own list, `messages.yaml`, for the program of a channel, the sources'
// own, `next`, unless another is named.
export function sayings(channel: Channel = 'next'): Readonly<Record<string, Message>> {
    const { messages: list } = listed();
    return messages(list, placeOf(channel));
}

// value: an engine that answers every question with one error.
export function refusing(refusal: Error): Engine {
    return {
        ask: async () => {
            await Promise.resolve();
            throw refusal;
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

// value: an engine whose Mac has no name, which refuses `init` with none given, about what it is told, and answers every other command with
// its words.
export function unnamedMac(asked: string[][], about = ''): Engine {
    return {
        ask: async (_context, words, each: (answer: Answer) => void) => {
            asked.push([...words]);
            if (words[0] === 'init' && !words.includes('--name')) {
                throw unnamed.of(about);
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
        drawn: new Drawn({
            answers: reader,
            data,
            err: errors,
            out,
            present,
            refusals: reader,
            said,
        }),
        errors,
        out,
    };
}
