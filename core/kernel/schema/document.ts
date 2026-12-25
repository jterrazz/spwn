import type { Words } from './fault.ts';
import { treeAsWritten } from './kept.ts';
import { mapping, text } from './node.ts';
import type { Node } from './node.ts';
import type { Described } from './object.ts';
import { properties } from './properties.ts';
import type { Property } from './properties.ts';
import { Reading } from './reading.ts';
import type { Refusals } from './refusals.ts';
import type { Shape } from './shape.ts';
import { tree } from './tree.ts';
import { missing, reads } from './typed.ts';
import type { Type } from './typed.ts';

// value: one kind of document: the word its file opens with, the page that lists its keys, its root, and its own
// sentence for a refusal it keeps words for, or nothing, for the reading's own.
// invariant: a file says its kind and no number: one shape per kind is read, and a file that does not fit is told
// what to change, never rewritten.
export class Document<T> implements Described {
    readonly kind: string;
    readonly address: string;
    readonly root: Type<T>;
    readonly sentences: undefined | Words;

    constructor(given: {
        readonly address?: string;
        readonly kind: string;
        readonly root: Type<T>;
        readonly sentences?: Words;
    }) {
        this.kind = given.kind;
        this.address = given.address ?? '';
        this.root = given.root;
        this.sentences = given.sentences;
    }

    whole(): Property[] {
        return properties(this.kind, this.root.shape());
    }

    named(): string {
        return this.kind;
    }

    page(): string {
        return this.address;
    }

    describe(): Shape {
        return this.root.shape();
    }

    properties(): readonly Property[] {
        return this.whole();
    }

    // invariant: the kind is judged first, then every key; a reading answers the value, the tree it was read from,
    // and every refusal of the file at once, in the order of the file. The value is there only when nothing is refused.
    parse(file: string, raw: string | Uint8Array): readonly [T | undefined, Node | null, Refusals] {
        this.whole();
        const r = new Reading({
            file,
            head: 'kind',
            see: this.address,
            words: this.sentences,
        });
        const root = tree(raw, r);
        if (root === null) {
            return [undefined, null, r.sorted()];
        }
        const read = this.#judged(root, r);
        return [read, root, r.sorted()];
    }

    // invariant: a row the engine keeps is the JSON it wrote, and it is read many times a second: one written so is read
    // without the place of every letter. Whatever is not, or is refused, is read whole, for its places and its words.
    kept(file: string, raw: Uint8Array): readonly [T | undefined, Refusals] {
        const root = treeAsWritten(raw);
        const r = new Reading({ file, head: 'kind', see: this.address, words: this.sentences });
        const read = root === undefined ? undefined : this.#judged(root, r);
        if (read !== undefined) {
            return [read, r.sorted()];
        }
        const [whole, , refusals] = this.parse(file, raw);
        return [whole, refusals];
    }

    judge(file: string, raw: string | Uint8Array): readonly [Node | null, Refusals] {
        const [, root, refusals] = this.parse(file, raw);
        return [root, refusals];
    }

    #judged(root: Node, r: Reading): T | undefined {
        const { noun } = this.root.shape();
        const [key, kind] = root.key('kind');
        if (root.form === mapping && kind === null) {
            r.refuse(
                root,
                '',
                'no-kind',
                `it has no \`kind\`: ${noun} opens with \`kind: ${this.kind}\``,
            );
        } else if (root.form === mapping && (kind?.form !== text || kind.text !== this.kind)) {
            r.refuse(key, '', 'other-kind', `its kind is not \`${this.kind}\``);
        }
        const read = this.root[reads](root, '', r);
        return read === missing || r.refusals.length > 0 ? undefined : read;
    }
}
