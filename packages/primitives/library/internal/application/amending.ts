import { program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import {
    notHeld,
    notInPack,
    packUnread,
    parentFirst,
    throughPack,
    unreachablePiece,
    valueRefused,
} from '../../contract/changing.ts';
import type { ChangeInput } from '../../contract/inputs.ts';
import { documentOf, references } from '../domain/layout.ts';
import { named } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { itemsOf } from '../domain/parts.ts';
import { Draft, size } from './drafting.ts';
import type { Sources, Verdict } from './gateway/gateways.ts';
import { found } from './reading.ts';
import type { Found } from './reading.ts';

const listed: Readonly<Record<string, string>> = { pack: 'packs', plugin: 'plugins' };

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

// value: the names a pack gives, as it writes them, or why it cannot be read.
async function heldBy(
    sources: Sources,
    context: Context,
    pack: Name,
): Promise<Error | readonly string[]> {
    try {
        const { raw } = await found(sources, context, pack.toString());
        documentOf(raw);
        return references(raw);
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}

// value: the pack of a file that holds a plugin, none when no pack does.
// invariant: a pack nobody can read is never said to hold nothing: with no other that holds it, it cannot be known.
async function packOf(
    sources: Sources,
    context: Context,
    draft: Draft,
    plugin: Name,
): Promise<string | undefined> {
    const lost: Error[] = [];
    for (const { name } of draft.items('packs')) {
        if (name === undefined) {
            continue;
        }
        const holds = await heldBy(sources, context, name);
        if (holds instanceof Error) {
            lost.push(packUnread.because(`${plugin.toString()}, by ${name.toString()}`, holds));
        } else if (holds.some((one) => sameAs(one, name.source, plugin))) {
            return name.toString();
        }
    }
    const [unread] = lost;
    if (unread !== undefined) {
        throw unread;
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
    { asked, word }: { readonly asked: string; readonly word: string },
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
    if (holding.length === 0) {
        const mode = word === 'pack' ? notInPack : notHeld;
        throw mode.of(`${asked} is not in ${draft.name.toString()}`);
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

// invariant: what a file inherits is read from the parent it has, so a change of parent is asked alone: a list or a size
// asked with it would be made from the parent that goes.
function judgedAlone(file: Found, input: ChangeInput): void {
    const sized = sizes(input).map(([key, value]) => `--${key} ${String(value)}`);
    const held = (['add', 'drop'] as const).flatMap((flag) =>
        (input[flag] ?? []).map((one) => `--${flag} ${named(one).toString()}`),
    );
    const own = input.own === '' ? [] : ['--own'];
    const rest = [...sized, ...held, ...own];
    if (input.extends === '' || rest.length === 0) {
        return;
    }
    const change = `${program} library change ${file.name.toString()}`;
    const image = input.image === '' ? [] : [`--image ${named(input.image).toString()}`];
    const parent = named(input.extends).toString();
    const then = sized.length + held.length === 0 ? undefined : [change, ...image, ...rest];
    const first = `\`${change} --extends ${parent}\``;
    throw parentFirst.of(
        `--extends ${parent} was asked with ${rest.join(' ')}`,
        then === undefined ? `${first} alone` : `${first} first, then \`${then.join(' ')}\``,
    );
}

// value: the text of a file once changed as asked, its comments and every other line kept, and nothing written.
export async function amended(
    sources: Sources,
    context: Context,
    at: {
        readonly file: Found;
        readonly shown: string;
        readonly verdict: undefined | Verdict;
    },
    input: ChangeInput,
): Promise<string> {
    const { file } = at;
    judgedAsk(file, input);
    judgedAlone(file, input);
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
        await drop(sources, context, draft, { asked: one, word: file.entry.kind.word });
    }
    return draft.text;
}
