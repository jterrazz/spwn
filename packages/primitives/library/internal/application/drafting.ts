import { amend } from '@spwn/core/kernel/schema/amend';
import type { Change } from '@spwn/core/kernel/schema/amend';

import { byHand, inherited, parentUnread } from '../../contract/changing.ts';
import { invalid } from '../../contract/modes.ts';
import { documentOf } from '../domain/layout.ts';
import { named } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { itemsOf, scalarsOf } from '../domain/parts.ts';
import type { Item } from '../domain/parts.ts';
import type { Verdict } from './gateway/gateways.ts';
import type { Found } from './reading.ts';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export const size = 'size';

type Given = { readonly document: string; readonly file: string };

// value: a file as its text is changed step by step: its text now, and what each of its keys says with its parents.
export class Draft {
    readonly #own: boolean;
    readonly #shown: string;
    readonly #verdict: undefined | Verdict;
    readonly name: Name;
    text: string;

    constructor(
        file: Found,
        at: {
            readonly own: boolean;
            readonly shown: string;
            readonly verdict: undefined | Verdict;
        },
    ) {
        this.name = file.name;
        this.text = textIn(file);
        this.#own = at.own;
        this.#shown = at.shown;
        this.#verdict = at.verdict;
    }

    #read(): ReturnType<typeof documentOf> {
        try {
            return documentOf(new TextEncoder().encode(this.text));
        } catch (error) {
            throw invalid.because(this.#shown, error);
        }
    }

    has(key: string): boolean {
        return this.#read().has(key);
    }

    put(change: Change): void {
        const made = amend(this.text, change);
        if (made.kind === 'refused') {
            const mode = made.refusal === 'invalid' ? invalid : byHand;
            throw mode.of(`${this.#shown}:${String(made.line)}: ${made.says}`);
        }
        this.text = made.text;
    }

    // invariant: what a parent that cannot be read gives is never taken for nothing.
    #inherited(key: string): Given | undefined {
        const unread = this.#verdict?.unread;
        if (unread !== undefined && this.has('extends')) {
            throw parentUnread.of(`${this.name.toString()} may inherit its \`${key}\`: ${unread}`);
        }
        return this.#verdict?.given?.get(key);
    }

    // value: what a key says for this file, its own or its parent's, and the file that says it.
    #said(key: string): Given | undefined {
        if (!this.has(key)) {
            return this.#inherited(key);
        }
        const document = this.#read().get(key);
        return { document: JSON.stringify(unmapped(document)), file: this.name.toString() };
    }

    items(key: string): readonly Item[] {
        const said = this.#said(key);
        if (said === undefined) {
            return [];
        }
        const items = itemsOf(said.document, sourceOf(said.file));
        if (items === undefined) {
            throw byHand.of(`${this.#shown}: \`${key}\` holds an item that is no name`);
        }
        return items;
    }

    // invariant: a list or a size written in a file replaces its parent's whole, so a file with none of its own is never
    // given one that leaves out what it inherits: it is refused, or all it inherits is copied in it first.
    hold(key: string): void {
        const from = this.has(key) ? undefined : this.#inherited(key);
        if (from === undefined) {
            return;
        }
        if (!this.#own) {
            throw inherited.of(
                `${this.name.toString()} takes its \`${key}\` from ${from.file}: change ${from.file}, or add --own`,
            );
        }
        if (key === size) {
            for (const [word, value] of scalarsOf(from.document)) {
                this.put({ does: 'set', key: word, value, within: size });
            }
            return;
        }
        for (const one of this.items(key)) {
            this.put({
                by: one.by,
                does: 'add',
                item: one.name?.toString() ?? one.item,
                key,
                ...(one.beside === undefined ? {} : { beside: one.beside }),
            });
        }
    }
}

function unmapped(value: unknown): unknown {
    if (value instanceof Map) {
        return Object.fromEntries([...value].map(([key, one]) => [String(key), unmapped(one)]));
    }
    return Array.isArray(value) ? value.map((one) => unmapped(one)) : value;
}

export function sourceOf(file: string): string {
    return file.startsWith('@') ? named(file).source : '';
}

function textIn({ name, raw }: Found): string {
    try {
        return decoder.decode(raw);
    } catch {
        throw invalid.of(`${name.toString()}: it is no UTF-8 text`);
    }
}
