import { readChallenge } from '../../../../../kernel/channel/channel.ts';
import type { State } from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Dialed, Peer } from '../../../composition.ts';
import { askFar, newMacOf, outcome, pairOf } from './linktest.ts';
import type { Mac } from './linktest.ts';
import type { Option } from './specimen.ts';

const decoder = new TextDecoder();

export function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}

export function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: two Macs paired both ways, every channel, b on the build the options make of a.
export async function pairedBuilds(...options: Option[]): Promise<readonly [Mac, Mac]> {
    const a = await newMacOf('studio', '0.42.0');
    const b = await newMacOf('mini', '0.41.0', ...options);
    await pairOf(a, b);
    await pairOf(b, a);
    return [a, b];
}

export function peerOf(dialed: Dialed): Peer {
    if (dialed.peer === undefined) {
        throw new Error(`no peer: ${said(dialed.refused)}`);
    }
    return dialed.peer;
}

export function state(dialed: Dialed, family: string): State {
    return peerOf(dialed).verdict().of(family).state;
}

// value: what a far call ended with: none when it answered, its reason when it did not.
export async function asked(mac: Mac, dialed: Dialed, name: string): Promise<unknown> {
    return await outcome(askFar(mac, dialed, name));
}

export async function document(mac: Mac, dialed: Dialed, name: string): Promise<string> {
    return JSON.stringify(await askFar(mac, dialed, name));
}

// value: the channel a description document names, empty when it names none.
export function channelOf(written: string): string {
    const read: unknown = JSON.parse(written);
    if (typeof read === 'object' && read !== null && 'channel' in read) {
        return typeof read.channel === 'string' ? read.channel : '';
    }
    return '';
}

// value: a challenge the door of b draws for a's key.
export async function drawn(b: Mac, a: Mac): Promise<Uint8Array> {
    const raw = await b.link.challenge(background(), a.line);
    return readChallenge(decoder.decode(raw)).challenge;
}
