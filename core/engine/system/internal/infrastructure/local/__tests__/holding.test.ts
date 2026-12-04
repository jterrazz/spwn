import { closeSync, constants, mkdtempSync, openSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Hold } from '../../../../contract/kernel.ts';
import { descriptor, holding } from '../holding.ts';

// value: a named pipe in a folder of the proof's own, held open for writing by a process the proof kills, and the
// descriptor the proof reads it by, as the engine reads the stdin Spwn Next hands it.
function heldPipe(): readonly [string, number, Bun.Subprocess] {
    const folder = mkdtempSync(join(tmpdir(), 'held-'));
    const pipe = join(folder, 'pipe');
    Bun.spawnSync(['mkfifo', pipe]);
    const holder = Bun.spawn(['/bin/sh', '-c', 'exec sleep 600 > "$0"', pipe], { stdin: 'ignore' });
    return [folder, openSync(pipe, 'r'), holder];
}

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

    test('a hold on a descriptor ends once the last process that held the other end of its named pipe is gone', async () => {
        // Given - a named pipe held open by a process, and a hold on the descriptor that reads it
        const [folder, fd, holder] = heldPipe();
        const hold = descriptor(fd);

        // When - the process that held it is killed
        holder.kill('SIGKILL');
        await holder.exited;
        const first = await told(hold);
        closeSync(fd);
        rmSync(folder, { force: true, recursive: true });

        // Then - its end came first
        expect(first).toBe('ended');
    });

    test('a hold on a descriptor that does not wait reads on while its pipe is held, and ends once it is let go', async () => {
        // Given - a named pipe read by a descriptor that does not wait, and held open for writing by the proof
        const folder = mkdtempSync(join(tmpdir(), 'held-'));
        const pipe = join(folder, 'pipe');
        Bun.spawnSync(['mkfifo', pipe]);
        const fd = openSync(pipe, constants.O_RDONLY | constants.O_NONBLOCK);
        const writer = openSync(pipe, constants.O_WRONLY | constants.O_NONBLOCK);
        const hold = descriptor(fd);

        // When - the pipe stays held a while, then the proof lets go of it
        const held = await told(hold);
        closeSync(writer);
        const first = await told(hold);
        closeSync(fd);
        rmSync(folder, { force: true, recursive: true });

        // Then - the hold outlived the reads that found nothing yet, and ended with its pipe
        expect([held, first]).toStrictEqual(['hung', 'ended']);
    });

    test('letting go of a hold on a descriptor ends it, though its pipe stays held', async () => {
        // Given - a hold on a named pipe still held by a process, let go
        const [folder, fd, holder] = heldPipe();
        const hold = descriptor(fd);
        await hold.release();
        const first = await told(hold);
        holder.kill('SIGKILL');
        await holder.exited;
        closeSync(fd);
        rmSync(folder, { force: true, recursive: true });

        // Then - its end came first
        expect(first).toBe('ended');
    });
});
