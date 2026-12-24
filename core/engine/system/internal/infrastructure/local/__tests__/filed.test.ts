import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Answer } from '../../../../contract/kernel.ts';
import { realKernel } from '../kernel.ts';
import { kernelDoor } from './__setup__/door.ts';
import { ending } from './__setup__/ending.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const states: string[] = [];

afterAll(() => {
    for (const state of states) {
        rmSync(state, { force: true, recursive: true });
    }
});

onGuest('filed', () => {
    afterEach(settled);

    test('a file opened to append is never written at a place, nor a copy of it, and a number closed is forgotten', async () => {
        // Given - a file opened to append, a copy of it, then the file opened to write once the first is closed
        const kernel = realKernel(ending);
        const { door, state } = await kernelDoor(kernel, temporaryFolder);
        states.push(state);
        mkdirSync(join(state, 'held'), { mode: 0o700 });
        writeFileSync(join(state, 'held', 'file'), 'file');
        const held = await kernel.boot.openFolder(join(state, 'held'));
        const fd = 'value' in held ? held.value : -1;
        const { O_APPEND, O_NOFOLLOW, O_RDWR, O_WRONLY } = door.constants;
        const appending = await door.openat(fd, 'file', O_WRONLY + O_APPEND + O_NOFOLLOW, 0);
        const number = 'value' in appending ? appending.value : -1;
        const copy = await door.dup(number);
        const told = [
            await kernel.boot.write(number, new Uint8Array([1]), 0),
            await kernel.boot.write('value' in copy ? copy.value : -1, new Uint8Array([1]), 0),
        ];
        await door.close(number);
        const again = await door.openat(fd, 'file', O_RDWR + O_NOFOLLOW, 0);
        const wrote = await kernel.boot.write(
            'value' in again ? again.value : -1,
            new Uint8Array([33]),
            4,
        );

        // Then - both writes at a place are refused, and the file opened to write is written where it is told
        expect([...told, wrote]).toStrictEqual([
            { errno: door.constants.EINVAL },
            { errno: door.constants.EINVAL },
            { value: 1 },
        ]);
        expect(readFileSync(join(state, 'held', 'file'), 'utf8')).toBe('file!');
        for (const opened of [copy, again, held]) {
            await kernel.boot.close('value' in opened ? opened.value : -1);
        }
    });

    test('a path is taken from the root alone by every verb that opens, states or resolves one', async () => {
        // Given - the folder this process stands in, named without the root
        const kernel = realKernel(ending);
        const told = await Promise.all([
            kernel.boot.openFile('.'),
            kernel.boot.stat('.'),
            kernel.boot.realpath('.'),
        ]);

        // Then - each is refused as an argument the system refuses, never read from the process's folder
        expect(
            told.map((each) => ('errno' in each ? kernel.named(each.errno) : each)),
        ).toStrictEqual(['EINVAL', 'EINVAL', 'EINVAL']);
    });

    // invariant: a read is made away from the engine's one thread: it is never answered within the turn that asked it,
    // so the thread answers other calls while the bytes come, whatever the file's length.
    test('a read of a file is answered in a later turn of the engine, never within the turn that asked it', async () => {
        // Given - a file of the proof's own, opened by the real kernel
        const kernel = realKernel(ending);
        const { state } = await kernelDoor(kernel, temporaryFolder);
        states.push(state);
        writeFileSync(join(state, 'read'), 'bytes');
        const opened = await kernel.boot.openFile(join(state, 'read'));
        const fd = 'value' in opened ? opened.value : -1;

        // When - it is read, and the turn that asked it runs on as far as it goes
        let answered = false;
        async function answering(): Promise<Answer<Uint8Array>> {
            const said = await kernel.boot.read(fd, 16);
            answered = true;
            return said;
        }
        const reading = answering();
        for (let step = 0; step < 64; step += 1) {
            await Promise.resolve();
        }
        const within = answered;
        const said = await reading;
        await kernel.boot.close(fd);

        // Then - nothing was answered within the turn, and the bytes came after it
        expect([within, said]).toStrictEqual([false, { value: new TextEncoder().encode('bytes') }]);
    });

    test('a read handed a buffer puts its bytes there, and one too short for the count is refused', async () => {
        // Given - a file of the proof's own, opened by the real kernel, and a buffer of four bytes
        const kernel = realKernel(ending);
        const { state } = await kernelDoor(kernel, temporaryFolder);
        states.push(state);
        writeFileSync(join(state, 'into'), 'abcdef');
        const opened = await kernel.boot.openFile(join(state, 'into'));
        const fd = 'value' in opened ? opened.value : -1;
        const one = new Uint8Array(4);

        // When - it is read into that buffer twice, then for more than the buffer holds
        const first = await kernel.boot.read(fd, 4, one);
        const firstly = 'value' in first && [first.value.buffer === one.buffer, [...first.value]];
        const then = await kernel.boot.read(fd, 4, one);
        const past = await kernel.boot.read(fd, 5, one);
        await kernel.boot.close(fd);

        // Then - the same buffer held each answer in turn, and the longer count was refused
        expect([
            firstly,
            'value' in then && [then.value.buffer === one.buffer, [...then.value]],
            'errno' in past && kernel.named(past.errno),
        ]).toStrictEqual([[true, [97, 98, 99, 100]], [true, [101, 102]], 'EINVAL']);
    });
});
