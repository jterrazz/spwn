import { failed } from '../../contract/errors.ts';

// value: the line `git cat-file --batch` says before an object's bytes: its whole name, its kind and its size.
const header = /^(?<name>[0-9a-f]{40}|[0-9a-f]{64}) (?<kind>blob|commit|tag|tree) (?<size>\d+)$/u;

const decoder = new TextDecoder();

// value: one object `git cat-file --batch` said: the name, the kind and the bytes it said of it.
export type Answered = { readonly bytes: Uint8Array; readonly kind: string; readonly name: string };

// invariant: what `git cat-file --batch` says is read as it comes, cut anywhere between two chunks: each object a line
// of its name, its kind and its size, then that many bytes, then a line's end; a line of any other shape, `missing` or
// `ambiguous` among them, or bytes not followed by a line's end, refuses the whole read.
export class Answers {
    #held = new Uint8Array(0);

    add(chunk: Uint8Array): readonly Answered[] {
        const held = new Uint8Array(this.#held.length + chunk.length);
        held.set(this.#held);
        held.set(chunk, this.#held.length);
        const answered: Answered[] = [];
        let at = 0;
        for (;;) {
            const end = held.indexOf(0x0a, at);
            if (end === -1) {
                break;
            }
            const line = decoder.decode(held.subarray(at, end));
            const said = header.exec(line)?.groups;
            if (said?.name === undefined || said.kind === undefined || said.size === undefined) {
                throw failed.of(`git answered no object: ${line}`);
            }
            const size = Number(said.size);
            const after = end + 1 + size;
            if (held.length <= after) {
                break;
            }
            if (held[after] !== 0x0a) {
                throw failed.of(`git answered an object cut short: ${said.name}`);
            }
            answered.push({ bytes: held.slice(end + 1, after), kind: said.kind, name: said.name });
            at = after + 1;
        }
        this.#held = held.slice(at);
        return answered;
    }
}
