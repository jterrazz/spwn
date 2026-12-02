import { marshal } from '../../../../kernel/call/json.ts';
import {
    Answer,
    describing,
    differs,
    Frame,
    Hello,
    readAnswer,
    readDescription,
    Verdict,
} from '../../../../kernel/channel/channel.ts';
import type { Description } from '../../../../kernel/channel/channel.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from, unexpected } from '../../../../kernel/failure/mode.ts';
import { describe } from '../../../../kernel/schema/schema.ts';
import type { Wired } from '../../../../kernel/schema/schema.ts';
import type { Row } from '../../../device/contract/device.ts';
import { answered, badFrame } from '../../contract/link.ts';
import type { Transport } from './gateway/transport.ts';
import { strict } from './strict.ts';

export const encoder = new TextEncoder();
export const decoder = new TextDecoder();

// value: the hello of nothing, held where the other build's could not be read.
export const nothing = new Hello({
    build: { commit: '', version: '' },
    channels: new Map(),
    guards: [],
    link: '',
    needs: new Map(),
    spwn: 0,
});

export function refusedWhole(by: string): Verdict {
    return new Verdict({ channels: [], guards: [], needs: new Map(), refused: by });
}

// value: a key line without the words after the key: a key is the same key whatever it says of itself.
export function keyOf(line: string): string {
    const fields = line.trim().split(/\s+/u);
    return fields.length < 2 ? line : `${fields[0] ?? ''} ${fields[1] ?? ''}`;
}

// value: a failure as the door answers it in a frame's place: its code and its words.
export function refusal(error: unknown): Uint8Array {
    const held = from(error);
    return encoder.encode(
        new Answer({
            document: '',
            failure: { code: held.mode.code, says: held.message },
        }).written(),
    );
}

// value: whether a frame of the other build can be read: not when the hellos differ in format or link mark.
export function readable(verdict: Verdict): boolean {
    return verdict.refused !== 'spwn' && verdict.refused !== 'link';
}

// value: what this Mac holds of a far Mac it dialed, out of every hand but the link's own: the key line, the way to it,
// the challenge its hello answered and the count of the last frame sent on it, the other build's hello, the verdict of
// the two hellos, tripped when a channel's mark lied, and its build's description of each channel whose mark differs.
export type Held = {
    readonly challenge: Uint8Array;
    count: number;
    readonly line: string;
    there: Hello;
    theirs: ReadonlyMap<string, Description>;
    readonly transport: Transport;
    verdict: Verdict;
};

const held = new WeakMap<Peer, Held>();

export function heldOf(peer: Peer): Held {
    const found = held.get(peer);
    if (found === undefined) {
        throw unexpected.of('a peer this link did not dial');
    }
    return found;
}

// value: a far Mac this Mac dialed: the device by the name this Mac's book gave it, and the verdict of the two hellos.
// What else it holds is the link's alone, so nothing that holds a peer sends a frame past the link's checks.
export class Peer {
    readonly device: Row;

    constructor(device: Row, holding: Held) {
        this.device = device;
        held.set(this, holding);
    }

    verdict(): Verdict {
        return heldOf(this).verdict;
    }
}

// invariant: frames leave one at a time, each counted one above the last on the hello they follow, so the door reads
// them in the order they were counted.
export async function send(
    context: Context,
    peer: Peer,
    name: string,
    input: string,
): Promise<Uint8Array> {
    const holding = heldOf(peer);
    holding.count += 1;
    const frame = new Frame({
        call: name,
        challenge: holding.challenge,
        count: holding.count,
        input,
    });
    return await holding.transport.send(context, encoder.encode(frame.written()));
}

async function description(
    context: Context,
    peer: Peer,
    channel: string,
): Promise<Description | undefined> {
    try {
        const raw = await send(context, peer, describing, marshal({ channel }));
        const answer = readAnswer(decoder.decode(raw));
        if (answer.failure !== undefined) {
            return undefined;
        }
        const theirs = readDescription(answer.document);
        return theirs.channel === channel ? theirs : undefined;
    } catch {
        return undefined;
    }
}

// invariant: where two marks differ, the dialer asks the other build's description of that channel once, at the hello,
// so its sentence names the first place the two part; a description that cannot be read leaves that place unsaid and
// changes no verdict, since the marks alone decide.
export async function described(
    context: Context,
    peer: Peer,
    verdict: Verdict,
): Promise<ReadonlyMap<string, Description>> {
    const theirs = new Map<string, Description>();
    if (!readable(verdict)) {
        return theirs;
    }
    for (const status of verdict.channels) {
        const given =
            status.state === differs ? await description(context, peer, status.channel) : undefined;
        if (given !== undefined) {
            theirs.set(status.channel, given);
        }
    }
    return theirs;
}

// invariant: a document read strictly as the shape `answers` describes is the value it carries.
function promised<Out>(_read: unknown, _answers: Wired<Out>): _read is Out {
    return true;
}

// invariant: what comes back is read strictly as the document the channel's mark promised; one that does not read so
// trips the channel off, with every channel that needs it, until the next hello, and a refusal the far Mac said is
// answered as its words.
export function read<Out>(peer: Peer, family: string, raw: string, answers: Wired<Out>): Out {
    const holding = heldOf(peer);
    let answer: Answer;
    try {
        answer = readAnswer(raw);
        if (answer.failure === undefined) {
            strict(answer.document, describe(answers));
        }
    } catch (error) {
        holding.verdict = holding.verdict.trip(family);
        throw badFrame.because(peer.device.name, error);
    }
    if (answer.failure !== undefined) {
        throw answered.of(`${peer.device.name}: ${answer.failure.says}`);
    }
    const document: unknown = JSON.parse(answer.document);
    if (!promised(document, answers)) {
        throw badFrame.of(peer.device.name);
    }
    return document;
}
