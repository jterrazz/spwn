import type { Channel } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { broke } from './key.ts';
import { askChallenge, askGreet, askSend, read, writeReply } from './wire.ts';
import type { Message, Reply } from './wire.ts';

// value: what the link's own door answers over the one channel, each ask under the key ssh proved, and who is told what
// broke while it answered, none for a door that says nothing. A hello is answered with the door's own hello and its
// refusal, either or both, so a link refused still tells the dialer what differs.
export type Serving = {
    readonly broke?: ((error: Error) => void) | undefined;
    readonly challenge?: ((context: Context, line: string) => Promise<Uint8Array>) | undefined;
    readonly greet?:
        | ((context: Context, line: string, greeting: Uint8Array) => Promise<Reply>)
        | undefined;
    readonly serve?:
        | ((context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>)
        | undefined;
};

async function answered(
    door: Serving,
    context: Context,
    line: string,
    message: Message,
): Promise<Reply | undefined> {
    const { body, op } = message;
    const ask = async (): Promise<Reply> => {
        if (op === askChallenge && door.challenge !== undefined) {
            return { body: await door.challenge(context, line) };
        }
        if (op === askGreet && door.greet !== undefined) {
            return await door.greet(context, line, body);
        }
        if (op === askSend && door.serve !== undefined) {
            return { body: await door.serve(context, line, body) };
        }
        throw new Error('the door answers no such ask');
    };
    if (op !== askChallenge && op !== askGreet && op !== askSend) {
        return undefined;
    }
    try {
        return await ask();
    } catch (error) {
        return { refused: error instanceof Error ? error.message : String(error) };
    }
}

// invariant: the asks of one channel are answered in the order they came, each under the key ssh proved; a message
// the door cannot read ends the channel, and so does what breaks while it answers, which is told.
export async function carry(
    door: Serving,
    context: Context,
    line: string,
    channel: Channel,
): Promise<void> {
    try {
        for await (const message of read(channel)) {
            const reply = await answered(door, context, line, message);
            if (reply === undefined) {
                break;
            }
            channel.write(writeReply(reply));
        }
    } catch (error) {
        door.broke?.(
            new Error(`${broke}: ${error instanceof Error ? error.message : String(error)}`),
        );
    }
    channel.close();
}
