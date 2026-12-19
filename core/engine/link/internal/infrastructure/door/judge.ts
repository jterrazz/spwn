import type { OtherContext, PublicKeyContext } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { parsedOf, signing } from './key.ts';
import { lineOf, typeOf } from './ssh.ts';

// value: the keys a dialer may try on one connection, and the requests of any kind before the door hangs up.
const tries = 2;
const attempts = 128;

// value: what one connection's login has spent: its refusals, `none` asks, keys offered unsigned and requests, and
// the line of the key whose signature was verified, none before.
export type Judged = {
    failures: number;
    line: string;
    nones: number;
    queries: number;
    seen: number;
};

export type Recognize = (context: Context, line: string) => Promise<Row>;

// invariant: a key is judged each time the door is about to trust it: when it is offered, once its signature is
// verified, and once the handshake is over. Each judgement asks the book again and keeps nothing: what it answers is
// that key's own line or its refusal, so a dialer that asks about a key of the book it cannot sign for, then signs
// with another, is that other key or nobody. Who asks is read from what ssh proved, never from a word the dialer sent.
async function trusted(
    recognize: Recognize,
    context: Context,
    blob: Buffer,
    algo: string,
): Promise<string | undefined> {
    if (algo !== signing()[0] || typeOf(blob) !== signing()[0]) {
        return undefined;
    }
    const line = lineOf(blob);
    try {
        await recognize(context, line);
        return line;
    } catch {
        return undefined;
    }
}

// value: a refusal answered, unless it is the one that spends the tries: x/crypto then hangs up without the last
// failure message (`ssh/server.go:1018-1030`), and so does the door.
function goesOn(judged: Judged, asked: OtherContext | PublicKeyContext): boolean {
    const on = judged.failures < tries && judged.seen < attempts;
    if (on) {
        asked.reject(['publickey']);
    }
    return on;
}

// value: a key offered with no signature: accepted when the book trusts it, a free refusal for its first two.
function queried(judged: Judged, asked: PublicKeyContext, line: string | undefined): boolean {
    if (line !== undefined) {
        asked.accept();
        return true;
    }
    judged.queries += 1;
    judged.failures += judged.queries <= tries ? 0 : 1;
    return goesOn(judged, asked);
}

// invariant: the Go door's `MaxAuthTries` 2 as x/crypto counts it (`ssh/server.go:665-1030` at v0.59.0): the first
// `none` is free, a key offered and refused costs nothing for its first two, a signature refused costs one, and the
// door hangs up at two; 128 requests of any kind end it too.
export async function judge(
    recognize: Recognize,
    context: Context,
    judged: Judged,
    asked: OtherContext | PublicKeyContext,
): Promise<boolean> {
    judged.seen += 1;
    if (asked.method !== 'publickey') {
        judged.nones += asked.method === 'none' ? 1 : 0;
        judged.failures +=
            asked.method === 'none' && judged.nones === 1 && judged.failures === 0 ? 0 : 1;
        return goesOn(judged, asked);
    }
    const line = await trusted(recognize, context, asked.key.data, asked.key.algo);
    if (asked.signature === undefined || asked.blob === undefined) {
        return queried(judged, asked, line);
    }
    const parsed = line === undefined ? undefined : parsedOf(line);
    if (
        line !== undefined &&
        parsed?.verify(asked.blob, asked.signature, asked.hashAlgo) === true
    ) {
        judged.line = line;
        asked.accept();
        return true;
    }
    judged.failures += 1;
    return goesOn(judged, asked);
}
