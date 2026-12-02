import { isAlias, isMap, isScalar, isSeq } from 'yaml';
import type { Pair } from 'yaml';

import { mapping, Node, nothing, sequence, text } from './node.ts';
import type { Form } from './node.ts';
import { following } from './place.ts';
import type { Place } from './place.ts';
import type { Reading } from './reading.ts';
import { formOf } from './resolve.ts';
import { joined } from './shape.ts';
import { rangeOnly, scalarTag, viewOf } from './view.ts';
import type { View } from './view.ts';

function formFor(yaml: unknown, view: View): Form {
    if (isMap(yaml)) {
        return mapping;
    }
    return isSeq(yaml) ? sequence : formOf(scalarTag(view));
}

function keyProblem(key: unknown, view: View): string {
    if (key !== null && !isScalar(key)) {
        return 'a key is a plain word, never a list or a map';
    }
    if (key !== null && scalarTag(view) === '!!merge') {
        return 'a merge key (`<<`) is not read: write the keys where they are used';
    }
    return '';
}

type Entry = {
    readonly at: Node;
    readonly value: string;
    readonly view: View;
};

export class Grower {
    readonly place: Place;
    readonly reading: Reading;

    constructor(place: Place, reading: Reading) {
        this.place = place;
        this.reading = reading;
    }

    located(node: View, form: Form, written = ''): Node {
        const offset = node.range?.[0] ?? 0;
        const props = (node.anchor ?? '') !== '' || (node.tag ?? '') !== '';
        const blank =
            !props && node.type === 'PLAIN' && node.value === '' && node.range?.[1] === offset;
        const [line, column] = this.place.at(
            blank ? this.place.after(offset) : this.place.start(offset, props),
        );
        return new Node(form, line, column, written);
    }

    // value: where a node begins as the oracle places it: a map written as a block where its first key begins, any
    // other node where its first property or its first character is.
    placed(yaml: unknown, form: Form, written: string): Node {
        const pairs = isMap(yaml) && yaml.flow !== true ? yaml.items : [];
        const first = pairs[0] === undefined ? undefined : viewOf(pairs[0].key);
        if (first !== undefined && first.range !== null) {
            const at = this.located(first, form, written);
            const own = this.located(viewOf(yaml), form, written);
            return (own.line === at.line && own.column < at.column) || own.line < at.line
                ? own
                : at;
        }
        return this.located(viewOf(yaml), form, written);
    }

    grown(yaml: unknown, path: string): Node {
        if (isAlias(yaml)) {
            const n = this.located(viewOf(yaml), nothing);
            this.reading.refuse(
                n,
                path,
                'strict',
                `an alias (\`*${yaml.source}\`) is not read: write the value where it is used`,
            );
            return n;
        }
        const view = viewOf(yaml);
        const written = isScalar(yaml) && typeof yaml.value === 'string' ? yaml.value : '';
        const container = isMap(yaml) || isSeq(yaml);
        const n = this.placed(yaml, formFor(yaml, view), container ? '' : written);
        if ((view.anchor ?? '') !== '') {
            this.reading.refuse(
                n,
                path,
                'strict',
                `an anchor (\`&${view.anchor ?? ''}\`) is not read: write the value where it is used`,
            );
        }
        if (isSeq(yaml)) {
            for (const [i, item] of yaml.items.entries()) {
                n.items.push(this.grown(item, `${path}[${String(i)}]`));
            }
        }
        if (isMap(yaml)) {
            this.keyed(n, yaml.items, path);
        }
        return n;
    }

    entry(pair: Pair, held: View): Entry {
        const { key } = pair;
        const view = key === null || key === undefined ? rangeOnly(held.range) : viewOf(key);
        const value = isScalar(key) && typeof key.value === 'string' ? key.value : '';
        const at =
            key === null || key === undefined
                ? this.located(view, text, value)
                : this.placed(key, text, value);
        return { at, value, view };
    }

    keyed(n: Node, pairs: readonly Pair[], path: string): void {
        const first = new Map<string, Node>();
        for (const pair of pairs) {
            const held = viewOf(pair.value);
            const { at, value, view } = this.entry(pair, held);
            const problem = keyProblem(pair.key, view);
            if (problem !== '') {
                this.reading.refuse(at, path, 'strict', problem);
                continue;
            }
            const written = first.get(value);
            if (written !== undefined) {
                this.reading.refuse(
                    at,
                    joined(path, value),
                    'strict',
                    `\`${joined(path, value)}\` is written twice, the first time at line ${String(written.line)}`,
                );
                continue;
            }
            first.set(value, at);
            n.keys.push(at);
            n.items.push(
                this.nothingWritten(held, view)
                    ? this.empty(view)
                    : this.grown(pair.value, joined(path, value)),
            );
        }
    }

    nothingWritten(held: View, key: View): boolean {
        if (held.range === null) {
            return true;
        }
        return (
            held.value === '' &&
            held.type === 'PLAIN' &&
            !this.place.source.slice(key.range?.[1] ?? 0, held.range[0]).includes(':')
        );
    }

    // value: a value a pair does not write, placed where the token after its key and its indicator begins.
    empty(key: View): Node {
        const { source } = this.place;
        const at = following(source, key.range?.[1] ?? 0);
        const [line, column] = this.place.next(source[at] === ':' ? at + 1 : at);
        return new Node(nothing, line, column);
    }
}
