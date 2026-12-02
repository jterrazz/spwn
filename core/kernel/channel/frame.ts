import { marshal, Raw } from '../call/json.ts';
import { bytes, fieldsOf, parsed, raw, text, whole } from './strict.ts';
import type { Value } from './strict.ts';

// value: the format of the hello, the first word a build reads of another's; a hello of another format is refused
// before anything else of it is read.
export const format = 3;

// value: the size of a challenge, in bytes drawn from the system's randomness.
export const challengeSize = 32;

// value: the one call of the link itself: it answers this build's description of one channel, so the side whose
// mark differs says where the two descriptions part.
export const describing = 'link.describe';

function base64(held: Uint8Array): string {
    return Buffer.from(held).toString('base64');
}

// value: a document already written, as Go writes a `json.RawMessage`: compacted, and `null` when it holds nothing.
function rawOf(written: string): Raw | null {
    return written === '' ? null : new Raw(written);
}

// value: one call asked over a link: the challenge of the hello it follows, its count on that hello, the call by its
// name and its input, and nothing else. Who asks is the transport's to say, from the key it proved, so no word of a
// frame names a device, an owner or a place.
export class Frame {
    readonly call: string;
    readonly challenge: Uint8Array;
    readonly count: number;
    readonly input: string;

    constructor(frame: {
        readonly call: string;
        readonly challenge: Uint8Array;
        readonly count: number;
        readonly input: string;
    }) {
        this.call = frame.call;
        this.challenge = frame.challenge;
        this.count = frame.count;
        this.input = frame.input;
    }

    // value: the frame as the bytes on the wire.
    written(): string {
        return marshal({
            challenge: base64(this.challenge),
            count: this.count,
            call: this.call,
            input: rawOf(this.input),
        });
    }
}

// value: what a door hands a dialer before its hello: bytes drawn for that one hello, which the dialer's device key
// signs with it.
export class Challenge {
    readonly challenge: Uint8Array;

    constructor(challenge: { readonly challenge: Uint8Array }) {
        this.challenge = challenge.challenge;
    }

    written(): string {
        return marshal({ challenge: base64(this.challenge) });
    }
}

// value: the hello a dialer says, the public line of the key it says it with, and that key's signature of the
// challenge and the hello together.
export class Greeting {
    readonly hello: string;
    readonly key: string;
    readonly proof: Uint8Array;

    constructor(greeting: {
        readonly hello: string;
        readonly key: string;
        readonly proof: Uint8Array;
    }) {
        this.hello = greeting.hello;
        this.key = greeting.key;
        this.proof = greeting.proof;
    }

    written(): string {
        return marshal({ hello: rawOf(this.hello), key: this.key, proof: base64(this.proof) });
    }
}

export type Failure = { readonly code: string; readonly says: string };

// value: what a call asked over a link answers: its document, or the code and the words of the failure that refused
// it, never both.
export class Answer {
    readonly document: string;
    readonly failure: Failure | undefined;

    constructor(answer: { readonly document: string; readonly failure?: Failure }) {
        this.document = answer.document;
        this.failure = answer.failure;
    }

    written(): string {
        return marshal({
            document: this.document === '' ? undefined : new Raw(this.document),
            failure:
                this.failure === undefined
                    ? undefined
                    : { code: this.failure.code, says: this.failure.says },
        });
    }
}

// value: what `link.describe` reads: the channel whose description is asked.
export type Describe = { readonly channel: string };

// invariant: what a dialer's key signs is the format of the link, both keys of the connection (the dialer's, then
// the door's, each as its type and its base64), the challenge and the hello, each behind its length and all behind a
// prefix of their own: a signature made for one hello is never one of anything else the key signs, nor one for
// another door, another dialer or another format, and no two of its parts can be read as one another.
export function proved(
    held: number,
    dialer: string,
    door: string,
    challenge: Uint8Array,
    hello: Uint8Array,
): Uint8Array {
    const encoder = new TextEncoder();
    const parts = [
        encoder.encode(String(held)),
        encoder.encode(dialer),
        encoder.encode(door),
        challenge,
        hello,
    ];
    const prefix = encoder.encode('spwn link hello\n');
    const out = new Uint8Array(prefix.length + parts.reduce((sum, part) => sum + 4 + part.length, 0));
    out.set(prefix);
    let at = prefix.length;
    for (const part of parts) {
        new DataView(out.buffer).setUint32(at, part.length);
        out.set(part, at + 4);
        at += 4 + part.length;
    }
    return out;
}

// invariant: a document read strictly holds every word its type names and no other, and nothing after it.
function strict(written: string, names: readonly string[], what: string): ReadonlyMap<string, Value> {
    try {
        return fieldsOf(parsed(written), names, what);
    } catch (error) {
        throw new Error(
            `its ${what} does not read as one of format ${String(format)}: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
}

function within<T>(what: string, read: () => T): T {
    try {
        return read();
    } catch (error) {
        throw new Error(
            `its ${what} does not read as one of format ${String(format)}: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
}

// invariant: a frame is read strictly: a word this format does not hold refuses it, never dropped, so a frame that
// says more than a call and its input, as which device it comes from, is refused whole.
export function readFrame(written: string): Frame {
    const fields = strict(written, ['challenge', 'count', 'call', 'input'], 'frame');
    const f = within(
        'frame',
        () =>
            new Frame({
                call: text(fields.get('call'), 'call'),
                challenge: bytes(fields.get('challenge'), 'challenge'),
                count: whole(fields.get('count'), 'count', false),
                input: raw(fields.get('input')),
            }),
    );
    if (f.call === '') {
        throw new Error('its frame names no call');
    }
    if (f.challenge.length !== challengeSize) {
        throw new Error(`its frame follows no challenge of ${String(challengeSize)} bytes`);
    }
    if (f.count === 0) {
        throw new Error('its frame is counted from 1, and says 0');
    }
    return f;
}

// invariant: a challenge is read strictly, and holds the bytes of one challenge exactly.
export function readChallenge(written: string): Challenge {
    const fields = strict(written, ['challenge'], 'challenge');
    const c = within(
        'challenge',
        () => new Challenge({ challenge: bytes(fields.get('challenge'), 'challenge') }),
    );
    if (c.challenge.length !== challengeSize) {
        throw new Error(
            `its challenge holds ${String(c.challenge.length)} bytes, not ${String(challengeSize)}`,
        );
    }
    return c;
}

// invariant: a greeting is read strictly, and holds a hello, a key and a proof, none empty; the hello itself is read
// by `readHello`, its format first.
export function readGreeting(written: string): Greeting {
    const fields = strict(written, ['hello', 'key', 'proof'], 'greeting');
    const g = within(
        'greeting',
        () =>
            new Greeting({
                hello: raw(fields.get('hello')),
                key: text(fields.get('key'), 'key'),
                proof: bytes(fields.get('proof'), 'proof'),
            }),
    );
    if (g.hello === '' || g.key === '' || g.proof.length === 0) {
        throw new Error('its greeting holds a hello, a key and a proof, and one is empty');
    }
    return g;
}

// invariant: an answer is read as strictly as a frame, and holds a document or a failure, never both or neither.
export function readAnswer(written: string): Answer {
    const fields = strict(written, ['document', 'failure'], 'answer');
    const a = within('answer', () => {
        const failed = fields.get('failure');
        const failure =
            failed === undefined || (failed.kind === 'scalar' && failed.raw === 'null')
                ? undefined
                : fieldsOf(failed, ['code', 'says'], 'failure');
        return new Answer({
            document: raw(fields.get('document')),
            ...(failure === undefined
                ? {}
                : {
                      failure: {
                          code: text(failure.get('code'), 'code'),
                          says: text(failure.get('says'), 'says'),
                      },
                  }),
        });
    });
    if ((a.failure === undefined) === (a.document === '')) {
        throw new Error(
            `its answer holds a document or a failure, and holds ${a.failure === undefined ? 'neither' : 'both'}`,
        );
    }
    return a;
}
