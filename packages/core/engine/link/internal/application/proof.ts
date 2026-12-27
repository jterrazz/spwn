import { format, proved, readGreeting } from '../../../../kernel/channel/channel.ts';
import type { Greeting } from '../../../../kernel/channel/channel.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../device/contract/device.ts';
import { unproved } from '../../contract/link.ts';
import type { Composed } from './composed.ts';
import { decoder, encoder, keyOf } from './peer.ts';

// value: the door that proves a hello: the link as composed, the context, and the key line the transport proved.
export type Proving = {
    readonly composed: Composed;
    readonly context: Context;
    readonly line: string;
};

// invariant: a hello is proved only by the key the transport proved, signing this format, that key, this Mac's own
// key and the challenge drawn with the hello: a door that cannot read its own key proves none.
async function proves(
    proving: Proving,
    challenge: Uint8Array,
    greeting: Greeting,
): Promise<boolean> {
    const { composed, context, line } = proving;
    const { own, proves: check } = composed;
    if (check === undefined || own === undefined) {
        return false;
    }
    let mine: string;
    try {
        mine = await own(context);
    } catch {
        return false;
    }
    const message = proved({
        challenge,
        dialer: keyOf(line),
        door: keyOf(mine),
        format,
        hello: encoder.encode(greeting.hello),
    });
    return check(line, message, greeting.proof);
}

// value: why a greeting is refused unread, none when it is proved.
export async function unprovedGreeting(
    proving: Proving,
    drawn: { readonly challenge: Uint8Array | undefined; readonly device: Row },
    raw: Uint8Array,
): Promise<Error | undefined> {
    const { challenge, device } = drawn;
    if (challenge === undefined) {
        return unproved.of(`${device.name}: no challenge was drawn for this hello`);
    }
    let greeting: Greeting;
    try {
        greeting = readGreeting(decoder.decode(raw));
    } catch (error) {
        return unproved.because(device.name, error);
    }
    if (keyOf(greeting.key) !== keyOf(proving.line)) {
        return unproved.of(
            `${device.name}: the hello names another key than the one the link proved`,
        );
    }
    if (!(await proves(proving, challenge, greeting))) {
        return unproved.of(
            `${device.name}: the hello is not signed by its key for this challenge, this door and this format`,
        );
    }
    return undefined;
}
