import { EventEmitter } from 'node:events';
import { Client } from 'ssh2';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { Shell } from '../guest.ts';

// value: a session of ssh2 as a shell runs one command on it: what it was handed at its end, and its close.
class Channel extends EventEmitter {
    ended: Uint8Array | undefined;
    readonly stderr = new EventEmitter();

    close(): void {
        this.emit('close');
    }

    end(data: Uint8Array): void {
        this.ended = data;
        this.emit('exit', 0);
        this.close();
    }

    signal(): void {
        this.close();
    }
}

describe('guest', () => {
    // invariant: the growth of a machine's start (plan amendment 176): a program written into a machine reaches the
    // channel as the very bytes handed, a view of the same memory, never a copy of a hundred megabytes.
    test("a command's input reaches the guest's channel as the bytes it was handed, never copied", async () => {
        // Given - a shell over a session that keeps what it is handed, and an input inside a larger buffer
        const channel = new Channel();
        const client = new Client();
        Reflect.set(
            client,
            'exec',
            (_line: string, done: (error: undefined, opened: Channel) => void) => {
                done(undefined, channel);
            },
        );
        const whole = new Uint8Array(64);
        const input = whole.subarray(8, 40);

        // When - a command is run with that input
        const ran = await new Shell(client).run(background(), ['cat'], input, 1024);

        // Then - the session was handed the same memory, at the same place, of the same length
        expect([
            ran.exit,
            channel.ended?.buffer === whole.buffer,
            channel.ended?.byteOffset,
            channel.ended?.byteLength,
        ]).toStrictEqual([0, true, 8, 32]);
    });
});
