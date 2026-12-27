import { mark } from '@spwn/core/extension/display';
import { encoder, lines } from '@spwn/core/kernel/command/lines';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { heardOf } from '@spwn/core/kernel/command/wire';

export async function connected(
    input: AsyncIterable<unknown>,
    dial: () => Promise<Dialled>,
): Promise<string> {
    const request = encoder.encode('build\n');
    let offset = 0;
    for await (const chunk of input) {
        if (!(chunk instanceof Uint8Array)) {
            return '';
        }
        for (const byte of chunk) {
            if (byte !== request[offset]) {
                return '';
            }
            offset += 1;
        }
    }
    if (offset !== request.length) {
        return '';
    }
    const socket = await dial();
    try {
        socket.write(
            encoder.encode(`${JSON.stringify({ call: 'engine.judge', input: { mark } })}\n`),
        );
        const reply = heardOf((await lines(socket).next()) ?? '{}');
        if (reply.kind !== 'answer') {
            return '';
        }
        const { answer } = reply;
        return typeof answer === 'object' &&
            answer !== null &&
            'compatible' in answer &&
            answer.compatible === true
            ? `${mark}\n`
            : '';
    } finally {
        socket.close();
    }
}
