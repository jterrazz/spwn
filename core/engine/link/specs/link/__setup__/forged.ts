import {
    Answer,
    Frame,
    Greeting,
    proved,
    readAnswer,
} from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Key } from '../../../../device/specs/device/__setup__/key.ts';
import type { Mac } from './linktest.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a call written by hand: its name and its input, as a document written out.
export type Call = { readonly input: string; readonly name: string };

// value: the written frame `forge` sends, for a test that bends its words before it serves them: on the challenge of
// the hello this Mac last said to that one, and counted far above any frame the link sent.
export function counted(mac: Mac, to: Mac, call: Call): string {
    mac.forged += 1;
    return new Frame({
        call: call.name,
        challenge: mac.wires.get(to.name)?.drawn() ?? new Uint8Array(32),
        count: 2 ** 32 + mac.forged,
        input: call.input,
    }).written();
}

// value: what a door answers a frame written as given, under the key line given.
export async function served(
    to: Mac,
    line: string,
    frame: string,
    context: Context = background(),
): Promise<Answer> {
    const raw = await to.link.serve(context, line, encoder.encode(frame));
    try {
        return readAnswer(decoder.decode(raw));
    } catch (error) {
        return new Answer({
            document: '',
            failure: {
                code: 'unread',
                says: error instanceof Error ? error.message : String(error),
            },
        });
    }
}

// value: a frame written by hand, sent at the door of the Mac this one last dialed, under its own line unless given.
export async function forge(mac: Mac, to: Mac, call: Call, line = mac.line): Promise<Answer> {
    return await served(to, line, counted(mac, to, call));
}

export type Said = {
    readonly challenge: Uint8Array;
    readonly door: string;
    readonly format: number;
    readonly hello: string;
    readonly key: Key;
    readonly line: string;
    readonly names?: string | undefined;
};

function keyOf(line: string): string {
    return line.split(/\s+/u).slice(0, 2).join(' ');
}

// value: a greeting written by hand: a hello, said under the key line given and signed by the key given, for the
// format, the door's key line and the challenge given.
export async function greeting(said: Said): Promise<Uint8Array> {
    const proof = await said.key.sign(
        background(),
        proved({
            challenge: said.challenge,
            dialer: keyOf(said.line),
            door: keyOf(said.door),
            format: said.format,
            hello: encoder.encode(said.hello),
        }),
    );
    const key = said.names ?? said.line;
    return encoder.encode(new Greeting({ hello: said.hello, key, proof }).written());
}
