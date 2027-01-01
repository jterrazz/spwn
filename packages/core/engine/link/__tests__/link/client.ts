import type { Socket } from 'node:net';

import { bufferOf, Reader, text, uint32 } from '../../internal/infrastructure/door/ssh.ts';

// value: a client of an ssh agent, as OpenSSH asks one (draft-miller-ssh-agent): each request written whole, each
// reply read whole, in order.
export class AgentClient {
    #held = Buffer.alloc(0);
    readonly #replies: ((reply: Buffer) => void)[] = [];
    readonly #socket: Socket;

    constructor(socket: Socket) {
        this.#socket = socket;
        socket.on('data', (chunk: unknown) => {
            this.#held = Buffer.concat([this.#held, bufferOf(chunk)]);
            while (this.#held.length >= 4 && this.#held.length >= 4 + this.#held.readUInt32BE(0)) {
                const size = this.#held.readUInt32BE(0);
                this.#replies.shift()?.(this.#held.subarray(4, 4 + size));
                this.#held = this.#held.subarray(4 + size);
            }
        });
    }

    async request(...parts: readonly Uint8Array[]): Promise<Buffer> {
        const reply = new Promise<Buffer>((resolve) => {
            this.#replies.push(resolve);
        });
        this.#socket.write(text(Buffer.concat(parts)));
        return await reply;
    }

    async list(): Promise<readonly { blob: Buffer; comment: string }[]> {
        const read = new Reader(await this.request(Buffer.from([11])));
        if (read.byte() !== 12) {
            return [];
        }
        const count = read.uint32() ?? 0;
        return Array.from({ length: count }, () => ({
            blob: read.text() ?? Buffer.alloc(0),
            comment: read.text()?.toString() ?? '',
        }));
    }

    async sign(blob: Uint8Array, data: Uint8Array): Promise<Buffer | undefined> {
        const read = new Reader(
            await this.request(Buffer.from([13]), text(blob), text(data), uint32(0)),
        );
        return read.byte() === 14 ? read.text() : undefined;
    }

    async extension(kind: string, contents: Uint8Array): Promise<boolean> {
        return await this.succeeds(Buffer.from([27]), text(kind), contents);
    }

    async succeeds(...parts: readonly Uint8Array[]): Promise<boolean> {
        const reply = await this.request(...parts);
        return reply[0] === 6;
    }
}
