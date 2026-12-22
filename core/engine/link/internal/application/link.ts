import { badInput } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import { beforeSending } from '../../../../kernel/call/watched.ts';
import {
    compare,
    format,
    Greeting,
    proved,
    readChallenge,
    readHello,
} from '../../../../kernel/channel/channel.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Row } from '../../../device/contract/device.ts';
import { noKey } from '../../../device/contract/modes.ts';
import { off, refused, unanswered } from '../../contract/link.ts';
import { Answering } from './answering.ts';
import { UnansweredError } from './gateway/transport.ts';
import type { Transport } from './gateway/transport.ts';
import {
    decoder,
    described,
    encoder,
    keyOf,
    nothing,
    Peer,
    read,
    refusedWhole,
    send,
} from './peer.ts';
import type { Held } from './peer.ts';
import { Peers } from './peers.ts';
import { said } from './session.ts';
import type { Asked, Composed, Dialed } from './types.ts';

export { Peer } from './peer.ts';
export type { Asked, Composed, Dialed, Greeted, Own, Proves, Sign } from './types.ts';

// value: the link of this Mac: its door, which holds what each device that said hello told it, and the far Macs it
// dialed.
export class Link {
    readonly #answering: Answering;
    readonly #composed: Composed;
    readonly #peers = new Peers();
    readonly challenge: Answering['challenge'];
    readonly greet: Answering['greet'];
    readonly serve: Answering['serve'];

    constructor(composed: Composed) {
        this.#composed = composed;
        this.#answering = new Answering(composed, this.#peers);
        this.challenge = this.#answering.challenge;
        this.greet = this.#answering.greet;
        this.serve = this.#answering.serve;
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
            device,
            line,
            there: nothing,
            theirs: new Map(),
            transport,
            verdict: refusedWhole('spwn'),
        };
        const peer = new Peer(device, () => holding.verdict);
        try {
            holding.there = readHello(decoder.decode(raw));
        } catch (error) {
            this.#peers.add(peer, holding);
            return { peer, refused: refused.because(device.name, error) };
        }
        holding.verdict = compare(this.#composed.hello, holding.there);
        holding.theirs = await described(context, holding, holding.verdict);
        this.#peers.add(peer, holding);
        if (!holding.verdict.open()) {
            return { peer, refused: refused.of(this.#said(peer)) };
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
            throw refused.of(
                `${device.name}: this Mac's device key changed while it signed its hello`,
            );
        }
        const greeting = new Greeting({ hello: written, key: mine, proof }).written();
        return [challenge, await transport.greet(context, encoder.encode(greeting))];
    }

    #said(peer: Peer): string {
        const { there, theirs, verdict } = this.#peers.heldOf(peer);
        return said(this.#composed, peer.device.name, { there, verdict }, theirs);
    }

    // value: the Macs this Mac dialed, in the order it dialed them, whose link is open.
    peers = (): readonly Peer[] => this.#peers.open();

    // invariant: a call is sent only to a device this Mac's book still trusts, and only on a channel that is on, so one
    // off is refused here before a frame leaves; what comes back is read strictly as the document the channel's mark
    // promised.
    ask = async <Out>(
        context: Context,
        peer: Peer,
        call: Asked<Out>,
        input: unknown,
    ): Promise<Out> => {
        const holding = this.#peers.heldOf(peer);
        try {
            await this.#composed.recognize(context, holding.line);
        } catch (error) {
            this.#answering.drop(holding.line);
            throw error;
        }
        const { answers, name } = call;
        const family = name.includes('.') ? name.slice(0, name.indexOf('.')) : name;
        if (!holding.verdict.on(family)) {
            throw off.of(this.#said(peer));
        }
        let written: string;
        try {
            written = marshal(input);
        } catch (error) {
            throw badInput.because(name, error);
        }
        beforeSending(context, this.#composed.calls, name, written);
        let raw: Uint8Array;
        try {
            raw = await send(context, holding, name, written);
        } catch (error) {
            const mode = error instanceof UnansweredError ? unanswered : refused;
            throw mode.because(`${name} on ${peer.device.name}`, error);
        }
        return read(holding, family, decoder.decode(raw), answers);
    };
}
