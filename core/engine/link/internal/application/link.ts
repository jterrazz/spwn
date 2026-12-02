import { badInput, brick, unknown as unknownCall } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import {
    Answer,
    Challenge,
    challengeSize,
    compare,
    describing,
    format,
    Greeting,
    proved,
    readChallenge,
    readFrame,
    readGreeting,
    readHello,
    sentence,
    writeDescription,
} from '../../../../kernel/channel/channel.ts';
import type { Description, Frame, Hello, Verdict } from '../../../../kernel/channel/channel.ts';
import { fieldsOf, parsed, text } from '../../../../kernel/channel/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../../../kernel/failure/failure.ts';
import { from, unexpected } from '../../../../kernel/failure/mode.ts';
import type { Wired } from '../../../../kernel/schema/schema.ts';
import type { Row } from '../../../device/contract/device.ts';
import { noKey } from '../../../device/contract/modes.ts';
import { presenting } from '../../../device/contract/presented.ts';
import {
    badFrame,
    local,
    off,
    refused,
    replayed,
    undescribed,
    unopened,
    unproved,
} from '../../contract/link.ts';
import type { Transport } from './gateway/transport.ts';
import {
    decoder,
    described,
    encoder,
    heldOf,
    keyOf,
    nothing,
    Peer,
    read,
    readable,
    refusal,
    refusedWhole,
    send,
} from './peer.ts';
import type { Held } from './peer.ts';

export { Peer } from './peer.ts';

// value: what a door answers a hello: its own hello, refused or not, and why it refused the link, none when it is open.
export type Greeted = { readonly hello?: Uint8Array; readonly refused?: Error };

// value: what a dial ends with: the far Mac dialed, kept even when the link is refused so every call on it is refused,
// and why it was refused, none when it is open.
export type Dialed = { readonly peer?: Peer; readonly refused?: Error };

// value: a call as a far Mac is asked it: its name, and the document it answers, which its answer is read strictly as.
export type Asked<Out> = { readonly answers: Wired<Out>; readonly name: string };

// value: this Mac's device key as the link asks it: its public line, its signature of a message with the line it
// signed with, and whether a key signed one.
export type Own = (context: Context) => Promise<string>;
export type Sign = (
    context: Context,
    message: Uint8Array,
) => Promise<readonly [line: string, signature: Uint8Array]>;
export type Proves = (line: string, message: Uint8Array, signature: Uint8Array) => boolean;

// value: one link, as one side holds it: the device by the name this Mac's book gave it, the two hellos and their
// verdict, the challenge the hello answered, and the count of the last frame received on it.
type Session = {
    readonly challenge: Uint8Array;
    count: number;
    readonly device: Row;
    readonly there: Hello;
    readonly verdict: Verdict;
};

function bytesEqual(one: Uint8Array, other: Uint8Array): boolean {
    return Buffer.compare(Buffer.from(one), Buffer.from(other)) === 0;
}

// invariant: a frame is counted on the challenge of the hello it follows, and only above the last frame received on
// it: a frame of an earlier hello, or one received before, is refused and changes nothing.
function counted(session: Session, frame: Frame): Error | undefined {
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

// value: the link of this Mac as it is composed: its hello, the descriptions of its channels, the far calls it answers
// behind the book, the book's answer to a key, the key that signs this Mac's own hellos, and who is told a device the
// book recognized sent a frame naming a call this Mac answers to itself alone, none for a link that tells no one.
export type Composed = {
    // invariant: every call of the program, each already behind the book's door; the link answers the ones marked far.
    readonly calls: readonly Handler[];
    readonly descriptions: ReadonlyMap<string, Description>;
    readonly hello: Hello;
    readonly own?: Own | undefined;
    readonly proves?: Proves | undefined;
    readonly recognize: (context: Context, line: string) => Promise<Row>;
    readonly sign?: Sign | undefined;
    readonly tried?: ((context: Context, device: Row) => void) | undefined;
};

// value: the link of this Mac: what it holds of each device that said hello, by the key the transport proved, the
// challenge drawn for each key, and the far Macs it dialed.
export class Link {
    readonly #asked = new Map<string, Uint8Array>();
    readonly #composed: Composed;
    readonly #heard = new Map<string, Session>();
    #peers: Peer[] = [];

    constructor(composed: Composed) {
        this.#composed = composed;
    }

    // invariant: a challenge is drawn only for a key this Mac's book trusts, from the system's randomness, fresh at each
    // ask: it replaces any the key was handed before, and one hello alone may answer it, once.
    challenge = async (context: Context, line: string): Promise<Uint8Array> => {
        try {
            await this.#composed.recognize(context, line);
        } catch (error) {
            this.#drop(line);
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
            this.#drop(line);
            return { refused: from(error) };
        }
        const challenge = this.#take(line);
        const unread = await this.#unproved(context, line, { challenge, device }, raw);
        if (unread !== undefined || challenge === undefined) {
            this.#forget(line);
            return { refused: unread ?? unproved.of(device.name) };
        }
        return this.#heardFrom(line, device, challenge, readGreeting(decoder.decode(raw)).hello);
    };

    // value: why a greeting is refused unread, none when it is proved.
    async #unproved(
        context: Context,
        line: string,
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
        if (keyOf(greeting.key) !== keyOf(line)) {
            return unproved.of(`${device.name}: the hello names another key than the one the link proved`);
        }
        if (!(await this.#proves(context, line, challenge, greeting))) {
            return unproved.of(
                `${device.name}: the hello is not signed by its key for this challenge, this door and this format`,
            );
        }
        return undefined;
    }

    #heardFrom(line: string, device: Row, challenge: Uint8Array, written: string): Greeted {
        const hello = encoder.encode(this.#composed.hello.written());
        let there: Hello;
        try {
            there = readHello(written);
        } catch (error) {
            const verdict = refusedWhole('spwn');
            this.#heard.set(keyOf(line), { challenge, count: 0, device, there: nothing, verdict });
            return { hello, refused: refused.because(device.name, error) };
        }
        const verdict = compare(this.#composed.hello, there);
        const session = { challenge, count: 0, device, there, verdict };
        this.#heard.set(keyOf(line), session);
        if (!verdict.open()) {
            return { hello, refused: refused.of(this.#said(line, session)) };
        }
        return { hello };
    }

    // invariant: a hello is proved only by the key the transport proved, signing this format, that key, this Mac's own
    // key and the challenge drawn with the hello: a door that cannot read its own key proves none.
    async #proves(
        context: Context,
        line: string,
        challenge: Uint8Array,
        greeting: Greeting,
    ): Promise<boolean> {
        const { own, proves } = this.#composed;
        if (proves === undefined || own === undefined) {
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
        return proves(line, message, greeting.proof);
    }

    // invariant: a frame is answered only after the book recognizes the key that sent it, at every frame, and on a link
    // whose hello was open. It is read strictly, so a frame that says where it comes from is refused; it is answered
    // once, on the hello it follows, so a frame received before, or one of an earlier hello, is refused before it is
    // looked at further. `link.describe` alone is answered on a link a guard refused too, since the sentence of that
    // refusal names where the guard differs.
    serve = async (context: Context, line: string, raw: Uint8Array): Promise<Uint8Array> => {
        let device: Row;
        try {
            device = await this.#composed.recognize(context, line);
        } catch (error) {
            this.#drop(line);
            return refusal(error);
        }
        const session = this.#heard.get(keyOf(line));
        if (session === undefined) {
            return refusal(unopened.of(device.name));
        }
        if (!readable(session.verdict)) {
            return refusal(refused.of(this.#said(line, session)));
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
        this.#tried(context, device, frame.call);
        if (frame.call === describing) {
            return this.#describe(device.name, frame.input);
        }
        if (!session.verdict.open()) {
            return refusal(refused.of(this.#said(line, session)));
        }
        return await this.#invoked(context, line, session, frame);
    };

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
            return refusal(local.of(meta.name));
        }
        if (!session.verdict.on(brick(meta))) {
            return refusal(off.of(this.#said(line, session)));
        }
        if (meta.here?.(frame.input) === true) {
            return refusal(local.of(`${meta.name}: its input names a path of the Mac that answers`));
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
            return refusal(unexpected.because(meta.name, error));
        }
        return encoder.encode(new Answer({ document }).written());
    }

    #said(line: string, session: Session): string {
        return this.#sentence(session.device.name, session.there, session.verdict, this.#theirs(line));
    }

    // invariant: a device is said to have tried what is not its own only when a frame it sent, read whole, names a call
    // this program answers at this Mac alone: no build of the program asks one through the link, so no honest Mac is
    // ever said to. Who tried is the key the transport proved, as the book recognized it, never a word of the frame. A
    // frame that reaches nothing this Mac holds (a call it does not have, a far call on a channel that is off or that the
    // device was not paired for, a frame refused whole) changes nothing here, and accuses nobody.
    #tried(context: Context, device: Row, name: string): void {
        const { calls, tried } = this.#composed;
        if (tried !== undefined && calls.some((one) => one.meta().name === name && !one.meta().far)) {
            tried(context, device);
        }
    }

    // invariant: this build's description of a channel is given as its hello marked it, and a channel it does not
    // describe is refused: the description is the program's own, the same every device reads in its channels page.
    #describe(device: string, input: string): Uint8Array {
        let asked: string;
        try {
            asked = text(fieldsOf(parsed(input), ['channel'], 'describe').get('channel'), 'channel');
        } catch (error) {
            return refusal(badFrame.because(device, error));
        }
        const description = this.#composed.descriptions.get(asked);
        if (description === undefined) {
            return refusal(undescribed.of(asked));
        }
        return encoder.encode(new Answer({ document: writeDescription(description) }).written());
    }

    // value: the descriptions the other build gave, when this Mac dialed the device that holds this key.
    #theirs(line: string): ReadonlyMap<string, Description> {
        const peer = this.#peers.find((one) => keyOf(heldOf(one).line) === keyOf(line));
        return peer === undefined ? new Map() : heldOf(peer).theirs;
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
    #drop(line: string): void {
        this.#forget(line);
        this.#peers = this.#peers.filter((one) => keyOf(heldOf(one).line) !== keyOf(line));
    }

    #sentence(
        peer: string,
        there: Hello,
        verdict: Verdict,
        theirs: ReadonlyMap<string, Description>,
    ): string {
        const { descriptions, hello } = this.#composed;
        return sentence({ here: hello, mine: descriptions, peer, theirs, there, verdict });
    }

    // invariant: a Mac is dialed only by a key this Mac's book trusts, which is never this Mac's own: so no peer, and
    // nothing it says, can stand for this Mac. Its door draws a challenge, and this Mac's hello is signed with it, with
    // the format and both keys, by this Mac's device key, so a Mac with no device key dials none. Its hello is compared
    // to this Mac's the way it compares, so both sides hold one verdict; a link refused is kept, and every call on it
    // refused.
    dial = async (context: Context, line: string, transport: Transport): Promise<Dialed> => {
        let device: Row;
        try {
            device = await this.#composed.recognize(context, line);
        } catch (error) {
            return { refused: from(error) };
        }
        let greeted: readonly [Uint8Array, Uint8Array];
        try {
            greeted = await this.#greeted(context, device, line, transport);
        } catch (error) {
            const own = failureOf(error)?.mode.code === refused.code;
            return { refused: own ? from(error) : refused.because(device.name, error) };
        }
        const [challenge, raw] = greeted;
        const holding: Held = {
            challenge,
            count: 0,
            line,
            there: nothing,
            theirs: new Map(),
            transport,
            verdict: refusedWhole('spwn'),
        };
        const peer = new Peer(device, holding);
        try {
            holding.there = readHello(decoder.decode(raw));
        } catch (error) {
            this.#add(peer);
            return { peer, refused: refused.because(device.name, error) };
        }
        holding.verdict = compare(this.#composed.hello, holding.there);
        holding.theirs = await described(context, peer, holding.verdict);
        this.#add(peer);
        if (!holding.verdict.open()) {
            const said = this.#sentence(device.name, holding.there, holding.verdict, holding.theirs);
            return { peer, refused: refused.of(said) };
        }
        return { peer };
    };

    // value: the challenge the far door drew, and the hello it answered this Mac's signed hello with.
    async #greeted(
        context: Context,
        device: Row,
        line: string,
        transport: Transport,
    ): Promise<readonly [Uint8Array, Uint8Array]> {
        const { hello, own, sign } = this.#composed;
        if (own === undefined || sign === undefined) {
            throw noKey.of('this Mac');
        }
        const mine = await own(context);
        const { challenge } = readChallenge(decoder.decode(await transport.challenge(context)));
        const written = hello.written();
        const [signed, proof] = await sign(
            context,
            proved({
                challenge,
                dialer: keyOf(mine),
                door: keyOf(line),
                format,
                hello: encoder.encode(written),
            }),
        );
        if (keyOf(signed) !== keyOf(mine)) {
            throw refused.of(`${device.name}: this Mac's device key changed while it signed its hello`);
        }
        const greeting = new Greeting({ hello: written, key: mine, proof }).written();
        return [challenge, await transport.greet(context, encoder.encode(greeting))];
    }

    #add(peer: Peer): void {
        this.#peers = [
            ...this.#peers.filter((one) => one.device.fingerprint !== peer.device.fingerprint),
            peer,
        ];
    }

    // value: the Macs this Mac dialed, in the order it dialed them, whose link is open.
    peers = (): readonly Peer[] => this.#peers.filter((one) => one.verdict().open());

    // invariant: a call is sent only to a device this Mac's book still trusts, and only on a channel that is on, so one
    // off is refused here before a frame leaves; what comes back is read strictly as the document the channel's mark
    // promised.
    ask = async <Out>(
        context: Context,
        peer: Peer,
        call: Asked<Out>,
        input: unknown,
    ): Promise<Out> => {
        const holding = heldOf(peer);
        try {
            await this.#composed.recognize(context, holding.line);
        } catch (error) {
            this.#drop(holding.line);
            throw error;
        }
        const { answers, name } = call;
        const family = name.includes('.') ? name.slice(0, name.indexOf('.')) : name;
        if (!holding.verdict.on(family)) {
            const { there, theirs, verdict } = holding;
            throw off.of(this.#sentence(peer.device.name, there, verdict, theirs));
        }
        let written: string;
        try {
            written = marshal(input);
        } catch (error) {
            throw badInput.because(name, error);
        }
        let raw: Uint8Array;
        try {
            raw = await send(context, peer, name, written);
        } catch (error) {
            throw refused.because(peer.device.name, error);
        }
        return read(peer, family, decoder.decode(raw), answers);
    };
}
