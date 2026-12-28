import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { blob, blobBytes, head, headBytes } from '../../../__tests__/typed/clone/objects.ts';
import { Answers } from '../../../internal/domain/batch.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: what `git cat-file --batch` says of one object: its line, its bytes and a line's end.
function said(name: string, kind: string, bytes: Uint8Array): Uint8Array {
    return Uint8Array.from([
        ...encoder.encode(`${name} ${kind} ${String(bytes.length)}\n`),
        ...bytes,
        ...encoder.encode('\n'),
    ]);
}

// invariant: the answers of `git cat-file --batch` are read whole however the pipe cuts them; a line that names no
// object, `missing` among them, or bytes that run past their size, refuses the whole read in words of its own.
describe('batch', () => {
    test('two objects said one byte at a time are each read once, whole', () => {
        // Given - a blob and a commit as git says them, then the bytes cut one by one
        const whole = Uint8Array.from([
            ...said(blob, 'blob', blobBytes),
            ...said(head, 'commit', headBytes),
        ]);
        const answers = new Answers();

        // When - each byte is added in turn
        const read = [];
        for (const byte of whole) {
            read.push(...answers.add(Uint8Array.of(byte)));
        }

        // Then - each object once, its name, kind and bytes
        expect(read.map((one) => [one.name, one.kind, decoder.decode(one.bytes)])).toStrictEqual([
            [blob, 'blob', 'hi'],
            [head, 'commit', decoder.decode(headBytes)],
        ]);
    });

    test('a name git holds nothing at, or bytes that run past their size, refuse the read in their own words', async () => {
        // Given - a missing object, and an object whose bytes are a byte longer than its size says
        const missing = encoder.encode(`${blob} missing\n`);
        const longer = said(blob, 'blob', encoder.encode('hi!'));
        longer.set(encoder.encode('2'), blob.length + 6);

        // When - each is read
        const told = [
            await thrown(async () => await Promise.resolve(new Answers().add(missing))),
            await thrown(async () => await Promise.resolve(new Answers().add(longer))),
        ];

        // Then - each is refused, saying why
        expect(
            told.map((error) => (error instanceof Error ? error.message : 'read')),
        ).toStrictEqual([
            `system.failed: git answered no object: ${blob} missing`,
            `system.failed: git answered an object cut short: ${blob}`,
        ]);
    });
});
