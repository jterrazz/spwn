import { field } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { given, isGiven, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { compose } from '../../../composition.ts';
import type { Device } from '../../../composition.ts';
import type { Listing, Row } from '../../../contract/device.ts';
import { Anchor } from './anchor.adapter.ts';
import { assertListing, assertRow } from './answers.ts';
import { clock } from './fake.ts';
import { Key } from './key.ts';
import { Presence } from './presence.ts';

export const families = ['devices', 'machines', 'needs'] as const;

export const decoder = new TextDecoder();

// value: one Mac as a proof holds it: its brick, and the memory, key, sheet and keychain behind it.
export type Mac = {
    readonly anchor: Anchor;
    readonly brick: Device;
    readonly key: Key;
    readonly presence: Presence;
    readonly shelf: Process;
};

function composedOn(
    mac: Omit<Mac, 'brick'>,
    answered: () => readonly string[] = () => families,
): Mac {
    return {
        ...mac,
        brick: compose({
            anchor: mac.anchor,
            clock,
            families: answered,
            key: mac.key,
            presence: mac.presence,
            shelf: mac.shelf,
        }),
    };
}

// value: a Mac of the proofs, whose program answers the families given, the book's own proofs' when none.
export function newMac(answered?: () => readonly string[]): Mac {
    return composedOn(
        {
            anchor: new Anchor(),
            key: new Key(),
            presence: new Presence(),
            shelf: inProcess(),
        },
        answered,
    );
}

// value: the same Mac with its engine quit and opened again, a brick composed anew that remembers nothing.
export function restarted(mac: Mac): Mac {
    return composedOn(mac);
}

// value: what a call answers, or the failure it threw.
export type Asked = { readonly error: Error | undefined; readonly out: unknown };

export async function ask(
    handlers: readonly Handler[],
    context: Context,
    name: string,
    input: unknown,
): Promise<Asked> {
    const raw = marshal(input);
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    const { names } = handler.meta();
    const asking = names !== '' && isGiven(context) ? named(context, field(raw, names)) : context;
    try {
        return { error: undefined, out: await handler.invoke(asking, raw) };
    } catch (error) {
        return { error: error instanceof Error ? error : new Error(String(error)), out: undefined };
    }
}

// value: a call asked at this Mac, the owner having given his word.
export async function asked(mac: Mac, name: string, input: unknown): Promise<Asked> {
    return await ask(mac.brick.calls, given(background()), name, input);
}

export async function pair(mac: Mac, name: string, key: string, channels: string): Promise<Asked> {
    return await asked(mac, 'devices.pair', { channels, key, name });
}

// value: a pairing that must land, its row.
export async function paired(mac: Mac, name: string, key: string, channels = ''): Promise<Row> {
    const { error, out } = await pair(mac, name, key, channels);
    if (error !== undefined) {
        throw error;
    }
    assertRow(out);
    return out;
}

export async function list(mac: Mac): Promise<Listing> {
    const { error, out } = await asked(mac, 'devices.list', {});
    if (error !== undefined) {
        throw error;
    }
    assertListing(out);
    return out;
}

// value: a listing in four numbers and flags: the devices it trusts, the broken ones, changed, and unchecked.
export function brief(listing: Listing): readonly [number, number, boolean, boolean] {
    return [listing.devices.length, listing.broken.length, listing.changed, listing.unchecked];
}

// value: the code of the failure an answer carries, empty when it carries none.
export function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}

// value: the code of the failure an act threw, empty when it threw none.
export async function thrown(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return code(error) || `not a failure: ${String(error)}`;
    }
    return '';
}

// value: the base64 of a key line, the key itself.
export function blob(line: string): string {
    return line.split(' ')[1] ?? '';
}

// value: the book the memory holds, as it was written.
export async function written(mac: Mac): Promise<Uint8Array> {
    const [document] = await mac.shelf.get(background(), 'device.book', 'book');
    return document;
}
