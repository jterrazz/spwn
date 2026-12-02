// value: what a place of a document holds, as a person would say it.
export const nothing = 0;
export const text = 1;
export const number = 2;
export const yesNo = 3;
export const sequence = 4;
export const mapping = 5;

export type Form =
    | typeof mapping
    | typeof nothing
    | typeof number
    | typeof sequence
    | typeof text
    | typeof yesNo;

const said = ['nothing', 'text', 'a number', 'a yes or no', 'a list', 'a map of keys'];

// value: one place of a document, with where it is written: a scalar and its text, a list and its items, or keys and
// their values, in the order of the file.
export class Node {
    form: Form;
    line: number;
    column: number;
    text: string;
    keys: Node[];
    items: Node[];

    constructor(form: Form, line: number, column: number, written = '') {
        this.form = form;
        this.line = line;
        this.column = column;
        this.text = written;
        this.keys = [];
        this.items = [];
    }

    is(): string {
        return said[this.form] ?? '';
    }

    // value: a key of a map and what it holds; both null when the map does not write the key.
    key(name: string): readonly [Node | null, Node | null] {
        if (this.form !== mapping) {
            return [null, null];
        }
        const at = this.keys.findIndex((one) => one.text === name);
        return at === -1 ? [null, null] : [this.keys[at] ?? null, this.items[at] ?? null];
    }

    // value: every place a path of keys reaches, each list on the way opened: `app.methods.cask` is the cask of every
    // method. The empty path is the document itself.
    at(path: string): Node[] {
        let reached: Node[] = [this];
        if (path === '') {
            return reached;
        }
        for (const name of path.split('.')) {
            reached = reached.flatMap((node) =>
                node.opened().flatMap((opened) => {
                    const [, held] = opened.key(name);
                    return held === null ? [] : [held];
                }),
            );
        }
        return reached;
    }

    opened(): Node[] {
        return this.form === sequence ? this.items : [this];
    }
}
