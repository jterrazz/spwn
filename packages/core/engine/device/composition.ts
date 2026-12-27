import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { link, reach } from './contract/address.ts';
import { forget, key, list, pair, show } from './contract/device.ts';
import type { Hardware, Row } from './contract/device.ts';
import { addresses, routes } from './internal/application/addresses.ts';
import type { Route } from './internal/application/addresses.ts';
import type { Closed } from './internal/application/closed.ts';
import { Devices } from './internal/application/device.ts';
import { door } from './internal/application/door.ts';
import type { Anchor, Clock, Key, Presence } from './internal/application/gateway/gateway.ts';
import { openBook, store } from './internal/application/stores.ts';
import { proves } from './internal/domain/key.ts';
import {
    anchor as noAnchor,
    key as noKey,
    presence as noPresence,
} from './internal/infrastructure/absent/absent.ts';
import { crypto } from './internal/infrastructure/crypto/crypto.ts';

// value: the doors of the brick to this Mac, as whoever composes it hands them: its device key, the sheet that asks its
// owner, and the keychain item that keeps the head of the book.
export type {
    Anchor,
    Answer,
    Clock,
    Key,
    Presence,
} from './internal/application/gateway/gateway.ts';
export type { Head } from './internal/domain/book.ts';

export { absent, accepted, declined } from './internal/application/gateway/gateway.ts';

// value: the store of the book, which the engine hands the memory with every store a brick declares.
export const stores = [store, addresses];

// value: what the engine hands the brick: the shelf of its memory, its clock, the families of the calls the program
// answers, the name this Mac's first run kept, and the doors to this Mac; a door left out is the one of a Mac that
// reaches none, and a Mac handed no name shows itself by none.
export type Given = Route & {
    readonly hardware?: (context: Context) => Promise<Hardware>;
    readonly anchor?: Anchor;
    readonly clock: Clock;
    readonly families?: () => readonly string[];
    readonly key?: Key;
    readonly named?: (context: Context) => Promise<string>;
    readonly presence?: Presence;
    readonly shelf: Shelf;
};

// value: the brick as the engine holds it: its calls, the question the link asks of every far call, the one it asks
// of a key that says hello, and the door that puts a list of calls behind the book; and what the link asks of the
// key: this Mac's public line, this Mac's signature of a message, whether a device's key signed one, and a device by
// the name this Mac gave it.
export type Device = {
    readonly admit: (context: Context, line: string, channel: string) => Promise<Row>;
    readonly calls: readonly Handler[];
    // value: why no paired device is let in now, and what lets them in again; none when they are.
    readonly closed: (context: Context) => Promise<Closed | undefined>;
    readonly door: (handlers: readonly Handler[]) => readonly Handler[];
    readonly named: (context: Context, name: string) => Promise<Row>;
    readonly own: (context: Context) => Promise<string>;
    readonly proves: (line: string, message: Uint8Array, signature: Uint8Array) => boolean;
    readonly recognize: (context: Context, line: string) => Promise<Row>;
    readonly sign: (
        context: Context,
        message: Uint8Array,
    ) => Promise<readonly [line: string, signature: Uint8Array]>;
};

// invariant: the declaration of `devices.key` as a face that holds no brick asks it of the engine: nobody answers it
// invariant: through here, so what that face hears is the engine's own answer, or its refusal.
export function keyAsked(): Meta {
    return bindPlan(key, unanswered, unanswered).meta();
}

async function unnamed(): Promise<string> {
    return await Promise.resolve('');
}

async function unanswered(): Promise<never> {
    return await Promise.reject(new Error('answered by the engine that holds the device key'));
}

// invariant: the brick is composed whole with no door to this Mac: it then holds no key, keeps no head, asks nobody,
// and pairs no device. It reaches no key but the one it is handed, and never the owner's own keys or his agent.
export function compose(given: Given): Device {
    const devices = new Devices({
        hardware: given.hardware,
        routes: routes(given.shelf, given.clock, given),
        anchor: given.anchor ?? noAnchor,
        book: openBook(given.shelf),
        clock: given.clock,
        crypto,
        families: given.families ?? ((): readonly string[] => []),
        key: given.key ?? noKey,
        named: given.named ?? unnamed,
        presence: given.presence ?? noPresence,
    });
    return {
        admit: async (context, line, channel) => await devices.admit(context, line, channel),
        calls: [
            bindPlan(
                link,
                async (context, input) => await devices.link(context, input.name),
                async (context, input) => await devices.linkPlan(context, input.name),
                async (context, input) => await devices.linkSeen(context, input.name),
            ),
            bind(reach, async (context, input) => await devices.reach(context, input.device)),
            bind(list, async (context) => await devices.list(context)),
            bind(show, async (context, input) => await devices.show(context, input)),
            bindPlan(
                key,
                async (context) => await devices.key(context),
                async (context) => await devices.keyPlan(context),
            ),
            bindPlan(
                pair,
                async (context, input) => await devices.pair(context, input),
                async (context, input) => await devices.pairPlan(context, input),
            ),
            bindPlan(
                forget,
                async (context, input) => await devices.forget(context, input),
                async (context, input) => await devices.forgetPlan(context, input),
                async (context, input) => await devices.forgetSeen(context, input),
            ),
        ],
        closed: async (context) => await devices.closed(context),
        door: (handlers) => door(devices, handlers),
        named: async (context, name) => await devices.named(context, name),
        own: async (context) => await devices.own(context),
        proves: (line, message, signature) => proves(crypto, line, message, signature),
        recognize: async (context, line) => await devices.recognize(context, line),
        sign: async (context, message) => await devices.sign(context, message),
    };
}
