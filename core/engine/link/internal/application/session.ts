import { sentence } from '../../../../kernel/channel/channel.ts';
import type { Description, Frame, Hello, Verdict } from '../../../../kernel/channel/channel.ts';
import type { Row } from '../../../device/contract/device.ts';
import { replayed } from '../../contract/link.ts';
import type { Composed } from './types.ts';

// value: one link, as one side holds it: the device by the name this Mac's book gave it, the two hellos and their
// verdict, the challenge the hello answered, the count of the last frame received on it, and what stops each call that
// runs, by its count.
export type Session = {
    readonly challenge: Uint8Array;
    count: number;
    readonly device: Row;
    readonly running: Map<number, () => boolean>;
    readonly there: Hello;
    readonly verdict: Verdict;
};

// value: a link as its hello opens it: no frame received, and no call running.
export function begun(hello: Omit<Session, 'count' | 'running'>): Session {
    return { ...hello, count: 0, running: new Map() };
}

function bytesEqual(one: Uint8Array, other: Uint8Array): boolean {
    return Buffer.compare(Buffer.from(one), Buffer.from(other)) === 0;
}

// invariant: a frame is counted on the challenge of the hello it follows, and only above the last frame received on
// it: a frame of an earlier hello, or one received before, is refused and changes nothing.
export function counted(session: Session, frame: Frame): Error | undefined {
    const device = session.device.name;
    if (!bytesEqual(frame.challenge, session.challenge)) {
        return replayed.of(`${device}: the frame follows an earlier hello`);
    }
    if (frame.count <= session.count) {
        return replayed.of(
            `${device}: frame ${String(frame.count)} came after frame ${String(session.count)}`,
        );
    }
    session.count = frame.count;
    return undefined;
}

// value: the sentence that says where this build and the other's part, from this side.
export function said(
    composed: Composed,
    peer: string,
    seen: { readonly there: Hello; readonly verdict: Verdict },
    theirs: ReadonlyMap<string, Description>,
): string {
    const { descriptions, hello } = composed;
    const { there, verdict } = seen;
    return sentence({ here: hello, mine: descriptions, peer, theirs, there, verdict });
}
