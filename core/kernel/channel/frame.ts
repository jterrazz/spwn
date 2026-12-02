import { marshal } from '../call/json.ts';
import { base64, challengeSize, rawOf, strict, within } from './link.ts';
import { bytes, kept, text, whole } from './strict.ts';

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

// invariant: a frame is read strictly: a word this format does not hold refuses it, never dropped, so a frame that
// says more than a call and its input, as which device it comes from, is refused whole.
export function readFrame(written: string): Frame {
    const fields = strict(written, ['challenge', 'count', 'call', 'input'], 'frame');
    const read = within(
        'frame',
        () =>
            new Frame({
                call: text(fields.get('call'), 'call'),
                challenge: bytes(fields.get('challenge'), 'challenge'),
                count: whole(fields.get('count'), 'count', false),
                input: kept(fields.get('input')),
            }),
    );
    if (read.call === '') {
        throw new Error('its frame names no call');
    }
    if (read.challenge.length !== challengeSize) {
        throw new Error(`its frame follows no challenge of ${String(challengeSize)} bytes`);
    }
    if (read.count === 0) {
        throw new Error('its frame is counted from 1, and says 0');
    }
    return read;
}
