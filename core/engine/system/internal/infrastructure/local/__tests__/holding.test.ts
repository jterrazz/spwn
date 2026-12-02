import type { Hold } from '../../../../contract/kernel.ts';
import { holding } from '../holding.ts';

// value: a stream whose end the proof decides, as the stdin Spwn Next holds open.
function piped(): {
    readonly end: () => Promise<void>;
    readonly stream: ReadableStream<Uint8Array>;
} {
    const pipe = new TransformStream<Uint8Array, Uint8Array>();
    const writer = pipe.writable.getWriter();
    return {
        end: async () => {
            await writer.close();
        },
        stream: pipe.readable,
    };
}

async function hung(): Promise<string> {
    await Bun.sleep(1000);
    return 'hung';
}

async function ended(hold: Hold): Promise<string> {
    await hold.ended;
    return 'ended';
}

// value: what a hold told first: its end, or a second of nothing.
async function told(hold: Hold): Promise<string> {
    return await Promise.race([ended(hold), hung()]);
}

describe('holding', () => {
    test('the hold ends when the stream it reads ends', async () => {
        // Given - a hold on a stream that then ends
        const pipe = piped();
        const hold = holding(pipe.stream);
        await pipe.end();
        const first = await told(hold);

        // Then - its end came first
        expect(first).toBe('ended');
    });

    test('letting go of the hold ends it, though its stream stays open', async () => {
        // Given - a hold on a stream that never ends, let go
        const hold = holding(piped().stream);
        await hold.release();
        const first = await told(hold);

        // Then - its end came first
        expect(first).toBe('ended');
    });
});
