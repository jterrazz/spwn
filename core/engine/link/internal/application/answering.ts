import { brick, unknown as unknownCall } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import {
    Answer,
    Challenge,
    challengeSize,
    compare,
    describing,
    readFrame,
    readGreeting,
    readHello,
    writeDescription,
} from '../../../../kernel/channel/channel.ts';
import type { Frame, Hello } from '../../../../kernel/channel/channel.ts';
import { fieldsOf, parsed, text } from '../../../../kernel/channel/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from, unexpected } from '../../../../kernel/failure/mode.ts';
import type { Row } from '../../../device/contract/device.ts';
import { presenting } from '../../../device/contract/presented.ts';
import {
    badFrame,
    local,
    off,
    refused,
    undescribed,
    unopened,
    unproved,
} from '../../contract/link.ts';
import type { Composed, Greeted } from './composed.ts';
import { decoder, encoder, keyOf, nothing, readable, refusal, refusedWhole } from './peer.ts';
import type { Peers } from './peers.ts';
import { unprovedGreeting } from './proof.ts';
import { begun, counted, said } from './session.ts';
import type { Session } from './session.ts';
import { running, stoppedOn, stopping } from './stopping.ts';
import type { Running } from './stopping.ts';
import { Turns } from './turns.ts';

// value: a frame the door took: the session it came on, what it asks, and the call it begins, none for a word of the
// link's own.
type Taken = { readonly act?: Running; readonly frame: Frame; readonly session: Session };

// value: the door of this Mac: what it holds of each device that said hello, by the key the transport proved, and the
// challenge drawn for each key.
export class Answering {
    readonly #asked = new Map<string, Uint8Array>();
    readonly #composed: Composed;
    readonly #heard = new Map<string, Session>();
    readonly #peers: Peers;
    readonly #turns = new Turns();

    constructor(composed: Composed, peers: Peers) {
        this.#composed = composed;
        this.#peers = peers;
    }

    // invariant: a challenge is drawn only for a key this Mac's book trusts, from the system's randomness, fresh at each
    // ask: it replaces any the key was handed before, and one hello alone may answer it, once.
    challenge = async (context: Context, line: string): Promise<Uint8Array> => {
        try {
            await this.#composed.recognize(context, line);
        } catch (error) {
            this.drop(line);
            throw error;
        }
        const drawn = crypto.getRandomValues(new Uint8Array(challengeSize));
        this.#asked.set(keyOf(line), drawn);
        return encoder.encode(new Challenge({ challenge: drawn }).written());
    };

    // invariant: a hello is answered only to a key this Mac's book trusts, that answers the challenge this Mac drew for
    // it, signed by the key the transport proved and naming no other: a hello with no challenge, of another key, or
    // signed by any other key is refused unread, and the session that key held before is dropped. It is answered with
    // this Mac's own hello, refused or not, so the other side can say what differs. The verdict is the one both sides
    // reach, and it is held under the key the transport proved, never under a word of the hello.
    greet = async (context: Context, line: string, raw: Uint8Array): Promise<Greeted> => {
        let device: Row;
        try {
            device = await this.#composed.recognize(context, line);
        } catch (error) {
            this.drop(line);
            return { refused: from(error) };
        }
        const challenge = this.#take(line);
        const proving = { composed: this.#composed, context, line };
        const unread = await unprovedGreeting(proving, { challenge, device }, raw);
        if (unread !== undefined || challenge === undefined) {
            this.#forget(line);
            return { refused: unread ?? unproved.of(device.name) };
        }
        return this.#heardFrom(line, device, challenge, readGreeting(decoder.decode(raw)).hello);
    };

    #heardFrom(line: string, device: Row, challenge: Uint8Array, written: string): Greeted {
        const hello = encoder.encode(this.#composed.hello.written());
        let there: Hello;
        try {
            there = readHello(written);
        } catch (error) {
            const verdict = refusedWhole('spwn');
            this.#heard.set(keyOf(line), begun({ challenge, device, there: nothing, verdict }));
            return { hello, refused: refused.because(device.name, error) };
        }
        const verdict = compare(this.#composed.hello, there);
        const session = begun({ challenge, device, there, verdict });
        this.#heard.set(keyOf(line), session);
        if (!verdict.open()) {
            return { hello, refused: refused.of(this.#said(session)) };
        }
        return { hello };
    }

    // invariant: a frame is answered only after the book recognizes the key that sent it, at every frame, and on a link
    // whose hello was open. It is read strictly, so a frame that says where it comes from is refused; it is answered
    // once, on the hello it follows, so a frame received before, or one of an earlier hello, is refused before it is
    // looked at further. `link.describe` alone is answered on a link a guard refused too, since the sentence of that
    // refusal names where the guard differs.
    serve = async (context: Context, line: string, raw: Uint8Array): Promise<Uint8Array> => {
        const taken = await this.#turns.next(
            keyOf(line),
            async () => await this.#taken(context, line, raw),
        );
        if (taken instanceof Uint8Array) {
            return taken;
        }
        const { act, frame, session } = taken;
        try {
            await this.#tried(context, session.device, frame.call);
            if (frame.call === describing) {
                return this.#describe(session.device.name, frame.input);
            }
            if (!session.verdict.open()) {
                return refusal(refused.of(this.#said(session)));
            }
            return await this.#invoked(act?.context ?? context, line, session, frame);
        } finally {
            act?.ended();
        }
    };

    // invariant: the frame that stops a call is read as any other, behind the book, the hello and the count, and while
    // the call it stops still runs. It asks nothing but that: a frame that names a call is refused here.
    stop = async (context: Context, line: string, raw: Uint8Array): Promise<Uint8Array> => {
        const taken = await this.#turns.next(
            keyOf(line),
            async () => await this.#taken(context, line, raw),
        );
        if (taken instanceof Uint8Array) {
            return taken;
        }
        const { act, frame, session } = taken;
        act?.ended();
        if (frame.call !== stopping) {
            return refusal(unknownCall.of(frame.call));
        }
        if (!session.verdict.open()) {
            return refusal(refused.of(this.#said(session)));
        }
        try {
            return stoppedOn(session, frame.input);
        } catch (error) {
            return refusal(badFrame.because(session.device.name, error));
        }
    };

    async #taken(context: Context, line: string, raw: Uint8Array): Promise<Taken | Uint8Array> {
        let device: Row;
        try {
            device = await this.#composed.recognize(context, line);
        } catch (error) {
            this.drop(line);
            return refusal(error);
        }
        const session = this.#heard.get(keyOf(line));
        if (session === undefined) {
            return refusal(unopened.of(device.name));
        }
        if (!readable(session.verdict)) {
            return refusal(refused.of(this.#said(session)));
        }
        let frame: Frame;
        try {
            frame = readFrame(decoder.decode(raw));
        } catch (error) {
            return refusal(badFrame.because(device.name, error));
        }
        const counting = counted(session, frame);
        if (counting !== undefined) {
            return refusal(counting);
        }
        return frame.call === stopping
            ? { frame, session }
            : { act: running(context, session, frame.count), frame, session };
    }

    // invariant: a call not marked far is refused before its handler runs, and so is a call on a channel that is off,
    // and a far call whose input names a path of the Mac that answers. Who asks is the key the transport proved, handed
    // to the door of the book, and never a word of the frame.
    async #invoked(
        context: Context,
        line: string,
        session: Session,
        frame: Frame,
    ): Promise<Uint8Array> {
        const handler = this.#composed.calls.find((one) => one.meta().name === frame.call);
        if (handler === undefined) {
            return refusal(unknownCall.of(frame.call));
        }
        const meta = handler.meta();
        if (!meta.far) {
            return refusal(local.of(spelledOf(meta.name)));
        }
        if (!session.verdict.on(brick(meta))) {
            return refusal(off.of(this.#said(session)));
        }
        if (meta.here?.(frame.input) === true) {
            return refusal(
                local.of(`${spelledOf(meta.name)}: its input names a path of the Mac that answers`),
            );
        }
        let out: unknown;
        try {
            out = await handler.invoke(presenting(context, line), frame.input);
        } catch (error) {
            return refusal(error);
        }
        let document: string;
        try {
            document = marshal(out);
        } catch (error) {
            return refusal(unexpected.because(spelledOf(meta.name), error));
        }
        return encoder.encode(new Answer({ document }).written());
    }

    #said(session: Session): string {
        return said(this.#composed, session.device.name, session);
    }

    // invariant: a device is said to have tried what is not its own only when a frame it sent, read whole, names a call
    // this program answers at this Mac alone: no honest Mac asks one through the link, and a frame that reaches nothing
    // this Mac holds accuses nobody.
    async #tried(context: Context, device: Row, name: string): Promise<void> {
        const { calls, tried } = this.#composed;
        if (
            tried !== undefined &&
            calls.some((one) => one.meta().name === name && !one.meta().far)
        ) {
            await tried(context, device);
        }
    }

    // invariant: this build's description of a channel is given as its hello marked it, and a channel it does not
    // describe is refused: the description is the program's own, the same every device reads in its channels page.
    #describe(device: string, input: string): Uint8Array {
        let asked: string;
        try {
            asked = text(
                fieldsOf(parsed(input), ['channel'], 'describe').get('channel'),
                'channel',
            );
        } catch (error) {
            return refusal(badFrame.because(device, error));
        }
        const description = this.#composed.descriptions.get(asked);
        if (description === undefined) {
            return refusal(undescribed.of(asked));
        }
        return encoder.encode(new Answer({ document: writeDescription(description) }).written());
    }

    // value: the challenge drawn for this key, taken: no second hello answers it.
    #take(line: string): Uint8Array | undefined {
        const drawn = this.#asked.get(keyOf(line));
        this.#asked.delete(keyOf(line));
        return drawn;
    }

    // value: what a key said hello with dropped, and the challenge drawn for it, while this Mac's own dial of it stays.
    #forget(line: string): void {
        this.#heard.delete(keyOf(line));
        this.#asked.delete(keyOf(line));
    }

    // invariant: a key the book no longer recognizes keeps nothing here: what it said hello with, and every peer this
    // Mac dialed with it, are dropped at the first frame or hello that finds it forgotten.
    drop(line: string): void {
        this.#forget(line);
        this.#peers.without(line);
    }
}
