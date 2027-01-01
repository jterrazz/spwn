import type { Plan } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { createHash } from 'node:crypto';

import type { Made } from '../../contract/documents.ts';
import type { NewInput } from '../../contract/inputs.ts';
import { planMoved, textInvalid, textUnplanned } from '../../contract/making.ts';
import { composed } from '../domain/composed.ts';
import { kindOf, starter } from '../domain/kind.ts';
import { documentOf, fileOf, judged, references, takesBack } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import type { Sources } from './gateway/gateways.ts';
import { proposing } from './reading.ts';
import { reaches, unsigned } from './validate.ts';
import { verdictOf, wordsOf } from './weighing.ts';
import { create, free, placeOf } from './writing.ts';
import type { Writing } from './writing.ts';

// value: the longest text a file of the Library is read with (apps/engine/opened.ts).
const longest = 1_048_576;

// value: what a person would not see in a text shown to them: a control, or a mark that turns the order of the letters.
const unseen = /[^\P{Cc}\t\n]|[\u200B\u200E\u200F\u2028-\u202E\u2066-\u2069\uFEFF]/u;

const machinefile = 'machinefile';

const lineAt = (text: string, index: number): number => text.slice(0, index).split('\n').length;

// value: the line of a text a fault is about: that of the key, or of the name, it says; none when it
// says none of this text.
function lineOf(text: string, says: string): number | undefined {
    const word = /`(?<word>[^`]+)`/u.exec(says)?.groups?.word;
    const key = /^(?<key>[a-z]+): /u.exec(says)?.groups?.key ?? word?.split(':')[0];
    const lines = text.split('\n');
    const at = key === undefined ? -1 : lines.findIndex((line) => line.startsWith(`${key}:`));
    const line =
        at === -1 ? lines.findIndex((one) => word !== undefined && one.includes(word)) : at;
    return line === -1 ? undefined : line + 1;
}

// value: a fault with the line it is about: the one the reader of YAML counted, else the one it is found at.
function placed(text: string, says: string): string {
    const plainly = says.replace(/^it is no YAML: /u, '').split('\n', 1)[0] ?? '';
    const counted = /^(?<line>\d+):\d+: /u.exec(plainly)?.groups?.line;
    const line = counted ?? (plainly.startsWith('it has no ') ? undefined : lineOf(text, plainly));
    const told = plainly.replace(/^\d+:\d+: /u, '');
    return line === undefined ? told : `line ${String(line)}: ${told}`;
}

// invariant: the bytes written are the very text that was given, and nothing in it is hidden from who reads it.
function bytesOf(name: string, text: string): Uint8Array {
    const hidden = unseen.exec(text);
    if (hidden !== null) {
        const point = (hidden[0].codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');
        const line = String(lineAt(text, hidden.index));
        throw textInvalid.of(`${name}: line ${line}: it holds a character nobody sees, U+${point}`);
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
        throw textInvalid.of(`${name}: ${placed(text, fault)}`);
    }
}

// value: the names the text gives that nothing here holds, each with why.
async function missingFrom(
    sources: Sources,
    context: Context,
    { data, name, place }: Writing,
): Promise<ReadonlyMap<string, string>> {
    const given = { from: name.source, own: place.tree() };
    const missing = new Map<string, string>();
    for (const reference of references(data)) {
        const says = await reaches(sources, context, { ...given, reference });
        if (says !== '') {
            missing.set(reference, says);
        }
    }
    return missing;
}

// invariant: a text that names a file nothing here holds may be written, and its plan says that name; any other reason
// no machine can be planned from it refuses it.
async function resolving(
    sources: Sources,
    context: Context,
    writing: Writing & { readonly written: string },
): Promise<readonly string[]> {
    const { data, entry, written } = writing;
    const name = writing.name.toString();
    sound(name, entry, [written, data]);
    const missing = await missingFrom(sources, context, writing);
    const gone = [...missing.values()].map((says) => `Not found: it ${says}`);
    if (entry.kind.word !== machinefile) {
        return gone;
    }
    const proposed = proposing(context, writing.name, data, entry);
    const { given, refused, unread } = await verdictOf(sources, proposed, name);
    const isMissing = (says: string): boolean => {
        const words = new Set([...wordsOf(says)].map((one) => one.replace(/^@[^/]+\//u, '')));
        return [...missing.keys()].some((one) => words.has(one.replace(/^@[^/]+\//u, '')));
    };
    const wrong = refused.find((says) => !isMissing(says));
    if (wrong !== undefined) {
        throw textUnplanned.of(`${name}: ${placed(written, wrong)}`);
    }
    const parent = documentOf(data).get('extends');
    return [
        ...(given === undefined
            ? [`What it comes to cannot be known: ${unread ?? 'its base cannot be read'}`]
            : composed(name, typeof parent === 'string' ? parent : undefined, given)),
        ...gone,
    ];
}

// value: a new file ready to write: what it is, what its text comes to, and the digest of the two and of its place.
type Ready = {
    readonly digest: string;
    readonly path: string;
    readonly says: readonly string[];
    readonly writing: Writing;
};

async function readied(sources: Sources, context: Context, input: NewInput): Promise<Ready> {
    const kind = kindOf(input.kind);
    const { name, place } = await placeOf(sources, context, input.name);
    const entry = { base: name.base, kind };
    const { text: written } = input;
    const data = written === null ? starter(kind) : bytesOf(name.toString(), written);
    const writing = { data, entry, name, place };
    await free(context, writing);
    const says = written === null ? [] : await resolving(sources, context, { ...writing, written });
    const path = place.where(fileOf(entry));
    const marked = JSON.stringify([name.toString(), path, new TextDecoder().decode(data), says]);
    return { digest: createHash('sha256').update(marked).digest('hex'), path, says, writing };
}

// invariant: a file held to a plan is made only while its text, its place and what it comes to are what that plan said.
export async function made(sources: Sources, context: Context, input: NewInput): Promise<Made> {
    const { digest, writing } = await readied(sources, context, input);
    if (input.seen !== '' && input.seen !== digest) {
        throw planMoved.of(writing.name.toString());
    }
    return await create(context, writing);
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
