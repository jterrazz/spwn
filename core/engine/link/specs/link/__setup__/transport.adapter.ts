import { readChallenge } from '../../../../../kernel/channel/channel.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Link, Transport } from '../../../composition.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the far end of a wire: whatever holds a link.
export type Far = { readonly link: Link };

// value: the in-memory transport from one Mac to another: it proves the dialer's key by handing the other's door the
// dialer's line, and nothing the dialer writes can change it; what the dialer sends is handed through `reword`, for a
// test that alters a greeting in flight; it keeps every frame it carried, as sent, and the challenge the far door drew
// for the last hello.
export class Wire implements Transport {
    readonly from: string;
    readonly to: Far;
    readonly #reword: ((greeting: string) => string) | undefined;
    readonly #sent: string[] = [];
    #challenge: Uint8Array = new Uint8Array(32);

    constructor(from: string, to: Far, reword?: (greeting: string) => string) {
        this.from = from;
        this.to = to;
        this.#reword = reword;
    }

    async challenge(context: Context): Promise<Uint8Array> {
        const raw = await this.to.link.challenge(context, this.from);
        try {
            this.#challenge = readChallenge(decoder.decode(raw)).challenge;
        } catch {
            return raw;
        }
        return raw;
    }

    // invariant: the far door answers its own hello even when it refuses the link, and the wire carries that hello
    // alone: each side reaches the verdict by itself.
    async greet(context: Context, hello: Uint8Array): Promise<Uint8Array> {
        const said =
            this.#reword === undefined
                ? hello
                : encoder.encode(this.#reword(decoder.decode(hello)));
        const { hello: answer, refused } = await this.to.link.greet(context, this.from, said);
        if (answer === undefined) {
            throw refused ?? new Error('the door answered nothing');
        }
        return answer;
    }

    async send(context: Context, frame: Uint8Array): Promise<Uint8Array> {
        this.#sent.push(decoder.decode(frame));
        return await this.to.link.serve(context, this.from, frame);
    }

    drawn(): Uint8Array {
        return this.#challenge;
    }

    sent(): readonly string[] {
        return [...this.#sent];
    }
}
