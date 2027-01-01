import type { Plan } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { createHash } from 'node:crypto';

import type { Made } from '../../contract/documents.ts';
import type { NewInput } from '../../contract/inputs.ts';
import { planMoved, textInvalid } from '../../contract/making.ts';
import { hiddenIn, shown } from '../domain/hidden.ts';
import { kindOf, starter } from '../domain/kind.ts';
import { fileOf, judged, takesBack } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import type { Sources } from './gateway/gateways.ts';
import { placed } from './placing.ts';
import { meaningOf } from './resolving.ts';
import type { Meaning } from './resolving.ts';
import { unsigned } from './validate.ts';
import { create, free, placeOf } from './writing.ts';
import type { Writing } from './writing.ts';

// value: the longest text a file of the Library is read with (apps/engine/opened.ts).
const longest = 1_048_576;

// invariant: the bytes written are the very text that was given, and nothing in it is hidden from who reads it.
function bytesOf(name: string, text: string): Uint8Array {
    const hidden = hiddenIn(text);
    if (hidden !== undefined) {
        throw textInvalid.of(`${name}: ${hidden}`);
    }
    if (!text.isWellFormed()) {
        throw textInvalid.of(`${name}: it holds half a character`);
    }
    const data = new TextEncoder().encode(text);
    if (data.length > longest) {
        throw textInvalid.of(`${name}: it is longer than 1 MiB`);
    }
    return data;
}

function sound(name: string, { kind }: Entry, [text, data]: readonly [string, Uint8Array]): void {
    const { faults } = judged(kind, data);
    const fault = faults[0] ?? (takesBack(kind, data) ? unsigned : undefined);
    if (fault !== undefined) {
        throw textInvalid.of(`${name}: ${shown(placed(text, fault))}`);
    }
}

// value: a new file ready to write: what it is, what its text comes to, and the digest of the two, of all
// that was read to say it, and of its place.
type Ready = {
    readonly digest: string;
    readonly path: string;
    readonly says: readonly string[];
    readonly writing: Writing;
};

// value: what a text comes to, once it reads well; nothing for the starting one.
async function resolved(
    sources: Sources,
    context: Context,
    writing: Writing & { readonly written: null | string },
): Promise<Meaning> {
    const { data, entry, name, written } = writing;
    if (written === null) {
        return { holds: [], says: [] };
    }
    sound(name.toString(), entry, [written, data]);
    return await meaningOf(sources, context, { ...writing, written });
}

async function readied(sources: Sources, context: Context, input: NewInput): Promise<Ready> {
    const kind = kindOf(input.kind);
    const { name, place } = await placeOf(sources, context, input.name);
    const entry = { base: name.base, kind };
    const { text: written } = input;
    const data = written === null ? starter(kind) : bytesOf(name.toString(), written);
    const writing = { data, entry, name, place };
    await free(context, writing);
    const { holds, says } = await resolved(sources, context, { ...writing, written });
    const path = place.where(fileOf(entry));
    const text = new TextDecoder().decode(data);
    const marked = JSON.stringify([name.toString(), path, text, says, holds]);
    return { digest: createHash('sha256').update(marked).digest('hex'), path, says, writing };
}

// invariant: a file held to a plan is made only while its text, its place and what it comes to are what that plan said.
export async function made(sources: Sources, context: Context, input: NewInput): Promise<Made> {
    const { digest, writing } = await readied(sources, context, input);
    if (input.seen !== '' && input.seen !== digest) {
        throw planMoved.of(writing.name.toString());
    }
    return await create(sources, context, writing);
}

// invariant: a file foretold is refused where its write is, and nothing is written.
export async function making(sources: Sources, context: Context, input: NewInput): Promise<Plan> {
    const { digest, path, says, writing } = await readied(sources, context, input);
    const lines = new TextDecoder().decode(writing.data).replace(/\n$/u, '').split('\n');
    return {
        digest,
        steps: [...lines.map((line, at) => `Add line ${String(at + 1)}: ${line}`), ...says],
        writes: [path],
    };
}
