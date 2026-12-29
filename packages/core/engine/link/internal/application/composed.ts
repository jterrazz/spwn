import type { Handler } from '../../../../kernel/call/call.ts';
import type { Description, Hello } from '../../../../kernel/channel/channel.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Wired } from '../../../../kernel/schema/schema.ts';
import type { Row } from '../../../device/contract/device.ts';
import type { Peer } from './peer.ts';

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

// value: the link of this Mac as it is composed: its hello, the descriptions of its channels, the far calls it answers
// behind the book, the book's answer to a key, the key that signs this Mac's own hellos, and who is told a device the
// book recognized sent a frame naming a call this Mac answers to itself alone, none for a link that tells no one;
// and how long a call told to stop is waited for, ten seconds unless said.
export type Composed = {
    // invariant: every call of the program, each already behind the book's door; the link answers the ones marked far.
    readonly calls: readonly Handler[];
    readonly descriptions: ReadonlyMap<string, Description>;
    readonly drawChallenge: () => Uint8Array;
    readonly hello: Hello;
    readonly own?: Own | undefined;
    readonly patience?: number | undefined;
    readonly proves?: Proves | undefined;
    readonly recognize: (context: Context, line: string) => Promise<Row>;
    readonly sign?: Sign | undefined;
    readonly tried?: ((context: Context, device: Row) => Promise<void>) | undefined;
};
