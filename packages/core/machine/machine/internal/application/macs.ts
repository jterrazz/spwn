import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { MacInput, Unlocking, WakeInput, Woken } from '../../contract/macs.ts';
import { badWake, hostFailed, noMac, unaddressed } from '../../contract/modes.ts';
import { addressed, deviceNamed, joined, packet } from '../domain/mac.ts';
import type { Paired } from '../domain/mac.ts';

// value: the paired Macs as the link reaches them: the Mac paired under a name, none for a name the book does not
// hold; the packet of a wake sent on the local network; whether the Mac's engine answers now; who tells the owner; the
// folder of the pre-boot known hosts; the wait before a told wake looks again, false once it is to look no more; and
// how long a told wake looks, in milliseconds; and who holds the watch of a told wake, which runs on after the wake
// answered, until it settles: Go ran it as a goroutine, and here no promise is dropped.
export type Macs = {
    readonly answers: ((context: Context, name: string) => Promise<boolean>) | undefined;
    readonly held: (watch: Promise<void>) => void;
    readonly known: string;
    readonly look: (context: Context) => Promise<boolean>;
    readonly mac: (context: Context, name: string) => Promise<Paired | undefined>;
    readonly send: ((context: Context, packet: Uint8Array) => Promise<void>) | undefined;
    readonly tell: (title: string, body: string) => void;
    readonly within: number;
};

async function paired(macs: Macs, context: Context, name: string): Promise<Paired> {
    if (!deviceNamed(name)) {
        throw noMac.of(name);
    }
    let mac: Paired | undefined;
    try {
        mac = await macs.mac(context, name);
    } catch (error) {
        throw hostFailed.because(name, error);
    }
    if (mac === undefined) {
        throw noMac.of(name);
    }
    return mac;
}

// invariant: an unlock answers where the owner's own ssh reaches the Mac's pre-boot sshd, which asks the disk's
// password: its address on the local network, read by ssh as a host alone, and a file of known hosts of its own,
// since that sshd holds another host key than the Mac it unlocks. A Mac the book does not hold, or one whose address
// the link does not know, is refused before anything is dialed.
export async function unlock(macs: Macs, context: Context, input: MacInput): Promise<Unlocking> {
    const mac = await paired(macs, context, input.mac);
    if (mac.state !== undefined && mac.state !== 'preboot') {
        throw unaddressed.of(
            `${input.mac}: the Mac is ${mac.state}. Unlock requires its preboot login and a separate host key`,
        );
    }
    if (!addressed(mac.address)) {
        throw unaddressed.of(input.mac);
    }
    return {
        mac: input.mac,
        address: mac.address,
        known: joined(macs.known, `${input.mac}.preboot`),
    };
}

// value: a told wake's watch: the Mac's engine asked after each look, until it answers, when the owner is told once,
// or until it is to look no more, or `within` has passed.
async function watched(
    macs: Macs,
    asked: Context,
    name: string,
    answers: NonNullable<Macs['answers']>,
): Promise<void> {
    const context: Context = { signal: AbortSignal.timeout(macs.within), values: asked.values };
    const answered = async (): Promise<void> => {
        if (await surely(answers(context, name))) {
            macs.tell('A Mac answers again', `${name} answers again`);
            return;
        }
        if (await surely(macs.look(context))) {
            await answered();
        }
    };
    await answered();
}

// invariant: a watch nobody awaits never fails: a question it cannot ask reads as no, so it looks no more.
async function surely(asked: Promise<boolean>): Promise<boolean> {
    try {
        return await asked;
    } catch {
        return false;
    }
}

// invariant: a wake sends one Wake-on-LAN packet to the Mac's hardware address, unless --no-packet, which is refused
// without --tell since it would do nothing. With --tell, the owner is told once, by a notice, the moment the Mac's
// engine answers again, looked at after each `look` for `within` after the wake answered; a Mac that never answers in
// that time is told nothing.
export async function wake(macs: Macs, context: Context, input: WakeInput): Promise<Woken> {
    const tell = input.tell === 'true';
    const send = input['no-packet'] !== 'true';
    if (!send && !tell) {
        throw badWake.of(input.mac);
    }
    const mac = await paired(macs, context, input.mac);
    if (tell && !macs.answers) {
        throw unaddressed.of(`${input.mac}: this pairing cannot detect a return or notify you`);
    }
    if (send) {
        const sent = packet(mac.hardware);
        if (sent === undefined || macs.send === undefined) {
            throw unaddressed.of(input.mac);
        }
        try {
            await macs.send(context, sent);
        } catch (error) {
            throw hostFailed.because(input.mac, error);
        }
    }
    if (tell && macs.answers) {
        macs.held(watched(macs, context, input.mac, macs.answers));
    }
    return { mac: input.mac, sent: send, told: tell };
}
