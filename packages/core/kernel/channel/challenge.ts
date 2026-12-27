import { marshal } from '../call/json.ts';
import { base64, challengeSize, strict, within } from './link.ts';
import { bytes } from './strict.ts';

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

// invariant: a challenge is read strictly, and holds the bytes of one challenge exactly.
export function readChallenge(written: string): Challenge {
    const fields = strict(written, ['challenge'], 'challenge');
    const read = within(
        'challenge',
        () => new Challenge({ challenge: bytes(fields.get('challenge'), 'challenge') }),
    );
    if (read.challenge.length !== challengeSize) {
        throw new Error(
            `its challenge holds ${String(read.challenge.length)} bytes, not ${String(challengeSize)}`,
        );
    }
    return read;
}
