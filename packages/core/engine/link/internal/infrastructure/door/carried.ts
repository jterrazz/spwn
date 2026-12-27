import type { Channel } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { broke } from './key.ts';
import { askChallenge, askGreet, askSend, askStop, read, writeReply } from './wire.ts';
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
    readonly stop?:
        | ((context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>)
        | undefined;
};

const asks: ReadonlySet<number> = new Set([askChallenge, askGreet, askSend, askStop]);

async function answered(
    door: Serving,
    context: Context,
    line: string,
    message: Message,
): Promise<Reply> {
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
        if (op === askStop && door.stop !== undefined) {
            return { body: await door.stop(context, line, body) };
        }
        throw new Error('the door answers no such ask');
    };
    try {
        return await ask();
    } catch (error) {
        return { refused: error instanceof Error ? error.message : String(error) };
    }
}

// invariant: the asks of one channel are answered in the order they came, each under the key ssh proved; a message
// the door cannot read ends the channel, and so does what breaks while it answers, which is told. One ask runs at a
// time, and beside it the door reads one stop and no more, whose reply follows the ask's: whatever comes behind waits
// unread, so a flood of stops is held by the dialer and never here.
export async function carry(
    door: Serving,
    context: Context,
    line: string,
    channel: Channel,
): Promise<void> {
    const told = (error: unknown): void => {
        door.broke?.(
            new Error(`${broke}: ${error instanceof Error ? error.message : String(error)}`),
        );
    };
    const replied = async (before: Promise<void>, reply: Promise<Reply>): Promise<void> => {
        const said = await reply;
        await before;
        try {
            channel.write(writeReply(said));
        } catch (error) {
            told(error);
            channel.close();
        }
    };
    let last = Promise.resolve();
    let stopped = false;
    try {
        for await (const message of read(channel)) {
            const stops = message.op === askStop;
            if (!stops || stopped) {
                await last;
            }
            if (!asks.has(message.op)) {
                break;
            }
            last = replied(last, answered(door, context, line, message));
            stopped = stops;
        }
    } catch (error) {
        told(error);
    }
    await last;
    channel.close();
}
