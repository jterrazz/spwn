import { program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { amend } from '@spwn/core/kernel/schema/amend';
import type { Change } from '@spwn/core/kernel/schema/amend';

import {
    byHand,
    inherited,
    throughPack,
    unreachablePiece,
    valueRefused,
} from '../../contract/changing.ts';
import type { ChangeInput } from '../../contract/inputs.ts';
import { invalid } from '../../contract/modes.ts';
import { documentOf, references } from '../domain/layout.ts';
import { named } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { itemsOf, scalarsOf } from '../domain/parts.ts';
import type { Item } from '../domain/parts.ts';
import type { Sources, Verdict } from './gateway/gateways.ts';
import { found } from './reading.ts';
import type { Found } from './reading.ts';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const listed: Readonly<Record<string, string>> = { pack: 'packs', plugin: 'plugins' };
const size = 'size';

// value: a file as its text is changed step by step: its text now, and what each of its keys says with its parents.
class Draft {
    readonly #given: NonNullable<Verdict['given']>;
    readonly #own: boolean;
    readonly #shown: string;
    readonly name: Name;
    text: string;

    constructor(
        file: Found,
        at: { readonly given: Verdict['given']; readonly own: boolean; readonly shown: string },
    ) {
        this.name = file.name;
        this.text = textIn(file);
        this.#given = at.given ?? new Map();
        this.#own = at.own;
        this.#shown = at.shown;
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

    // value: what a key says for this file, its own or its parent's, and the file that says it.
    #said(key: string): undefined | { readonly document: string; readonly file: string } {
        if (!this.has(key)) {
            return this.#given.get(key);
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
        const from = this.has(key) ? undefined : this.#given.get(key);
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

function sourceOf(file: string): string {
    return file.startsWith('@') ? named(file).source : '';
}

function textIn({ name, raw }: Found): string {
    try {
        return decoder.decode(raw);
    } catch {
        throw invalid.of(`${name.toString()}: it is no UTF-8 text`);
    }
}

// value: a file of the Library a change names, one that is there and that the file changed may name.
async function pieceOf(
    sources: Sources,
    context: Context,
    file: Name,
    { asked, kinds }: { readonly asked: string; readonly kinds: readonly string[] },
): Promise<Found> {
    const piece = await found(sources, context, asked);
    const { kind } = piece.entry;
    if (!kinds.includes(kind.word)) {
        throw valueRefused.of(
            `${asked} is of kind ${kind.word}, where ${kinds.join(' or ')} goes in ${file.toString()}`,
        );
    }
    if (piece.name.isYours() && !file.isYours()) {
        throw unreachablePiece.of(
            `${asked}: run \`${program} library copy ${asked} @${file.source}/${asked}\` first`,
        );
    }
    return piece;
}

async function add(
    sources: Sources,
    context: Context,
    draft: Draft,
    { asked, kinds }: { readonly asked: string; readonly kinds: readonly string[] },
): Promise<void> {
    const piece = await pieceOf(sources, context, draft.name, { asked, kinds });
    const key = listed[piece.entry.kind.word] ?? '';
    if (draft.items(key).some((one) => one.name?.equals(piece.name) === true)) {
        return;
    }
    draft.hold(key);
    draft.put({ by: 'name', does: 'add', item: piece.name.toString(), key });
}

// value: the pack of a file that holds a plugin, none when no pack does; a pack that cannot be read holds nothing.
async function packOf(
    sources: Sources,
    context: Context,
    draft: Draft,
    plugin: Name,
): Promise<string | undefined> {
    for (const { name } of draft.items('packs')) {
        if (name === undefined) {
            continue;
        }
        const pack = await found(sources, context, name.toString()).catch(() => undefined);
        const holds = pack === undefined ? [] : references(pack.raw);
        if (holds.some((one) => sameAs(one, name.source, plugin))) {
            return name.toString();
        }
    }
    return undefined;
}

function sameAs(written: string, source: string, name: Name): boolean {
    return itemsOf(JSON.stringify([written]), source)?.[0]?.name?.equals(name) === true;
}

async function drop(
    sources: Sources,
    context: Context,
    draft: Draft,
    asked: string,
): Promise<void> {
    const piece = named(asked);
    const holding = Object.values(listed).filter((key) =>
        draft.items(key).some((one) => one.name?.equals(piece) === true),
    );
    for (const key of holding) {
        draft.hold(key);
        for (const one of draft.items(key).filter((held) => held.name?.equals(piece) === true)) {
            draft.put({ by: one.by, does: 'drop', item: one.item, key });
        }
    }
    const pack = holding.length === 0 ? await packOf(sources, context, draft, piece) : undefined;
    if (pack !== undefined) {
        throw throughPack.of(`${asked} comes from ${pack}`);
    }
}

const shapes = {
    cpus: [/^[1-9]\d{0,3}$/u, 'a whole number, like 4'],
    memory: [/^[1-9]\d{0,5}[MGT]$/u, 'a whole number then M, G or T, like 8G'],
    disk: [/^[1-9]\d{0,5}[GT]$/u, 'a whole number then G or T, like 64G'],
} as const;

// invariant: the owner of `size:` reads how much each asks at a create alone, so an amount no create could read is
// refused here, before it is written. Processors are a number in the file, memory and disk a text.
function sizes(input: ChangeInput): readonly (readonly [string, number | string])[] {
    return (['cpus', 'memory', 'disk'] as const)
        .filter((key) => input[key] !== '')
        .map((key) => {
            const [shape, like] = shapes[key];
            if (!shape.test(input[key])) {
                throw valueRefused.of(`--${key} ${input[key]}: give ${like}`);
            }
            return [key, key === 'cpus' ? Number(input[key]) : input[key]] as const;
        });
}

// invariant: a change asks something, asks no piece both ways, and asks a pack for plugins alone.
function judgedAsk(file: Found, input: ChangeInput): void {
    const [adds, drops] = [input.add ?? [], input.drop ?? []];
    const both = adds.find((one) => drops.includes(one));
    if (both !== undefined) {
        throw valueRefused.of(`${both} is both added and dropped`);
    }
    const scalars = [input.image, input.extends, input.cpus, input.memory, input.disk];
    const scalar = scalars.some((one) => one !== '');
    const [name, { word }] = [file.name.toString(), file.entry.kind];
    if (word !== 'machinefile' && word !== 'pack') {
        throw valueRefused.of(`${name} is of kind ${word}: a Machinefile or a pack is changed so`);
    }
    if (word === 'pack' && (scalar || input.own !== '')) {
        throw valueRefused.of(`${name} is a pack, which holds plugins alone`);
    }
    if (!scalar && adds.length === 0 && drops.length === 0) {
        throw valueRefused.of(
            'the change asks nothing: give --add, --drop, --image, --extends, --cpus, --memory or --disk',
        );
    }
}

// value: the text of a file once changed as asked, its comments and every other line kept, and nothing written.
export async function amended(
    sources: Sources,
    context: Context,
    at: { readonly file: Found; readonly given: Verdict['given']; readonly shown: string },
    input: ChangeInput,
): Promise<string> {
    const { file } = at;
    judgedAsk(file, input);
    const draft = new Draft(file, { ...at, own: input.own !== '' });
    for (const [key, kind] of [
        ['extends', 'machinefile'],
        ['image', 'image'],
    ] as const) {
        if (input[key] !== '') {
            const asked = { asked: input[key], kinds: [kind] };
            const piece = await pieceOf(sources, context, file.name, asked);
            draft.put({ does: 'set', key, value: piece.name.toString() });
        }
    }
    const asked = sizes(input);
    if (asked.length > 0) {
        draft.hold(size);
    }
    for (const [key, value] of asked) {
        draft.put({ does: 'set', key, value, within: size });
    }
    const kinds = file.entry.kind.word === 'pack' ? ['plugin'] : ['plugin', 'pack'];
    for (const one of input.add ?? []) {
        await add(sources, context, draft, { asked: one, kinds });
    }
    for (const one of input.drop ?? []) {
        await drop(sources, context, draft, one);
    }
    return draft.text;
}
