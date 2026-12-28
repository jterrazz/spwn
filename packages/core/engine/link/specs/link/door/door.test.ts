import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { unknown } from '../../../../device/contract/modes.ts';
import {
    askFar,
    cutAll,
    forget,
    newMacOf,
    pairOf,
    reachOf,
} from '../../../__tests__/link/linktest.ts';
import type { Mac } from '../../../__tests__/link/linktest.ts';
import type { Dialed } from '../../../composition.ts';

function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: two Macs paired both ways, every channel, b one build behind a.
async function pairedBuilds(): Promise<readonly [Mac, Mac]> {
    const a = await newMacOf('studio', '0.42.0');
    const b = await newMacOf('mini', '0.41.0');
    await pairOf(a, b);
    await pairOf(b, a);
    return [a, b];
}

// value: the door refused the dialer's key while both keys were being proved, before any channel opened.
function refusedByTheDoor(dialed: Dialed): boolean {
    return dialed.peer === undefined && said(dialed.refused).includes('unable to authenticate');
}

afterEach(cutAll);

describe('door', () => {
    // invariant: two paired Macs open the link over ssh, each proving its device key: the dialer reaches the far Mac by
    // the name its book gave it, and the far Mac reads the dialer by the name its own book gave, from the key ssh proved.
    test('testTwoPairedMacsOpenTheLinkOverTheirKeys', async () => {
        // Given - two paired Macs
        const [a, b] = await pairedBuilds();

        // When - each reaches the other over ssh, and asks who it is and the notes
        const ab = await reachOf(a, b, b.name);
        const whoFromA = await askFar(a, ab, 'whoami.read');
        const notes = await askFar(a, ab, 'notes.read');
        const ba = await reachOf(b, a, a.name);
        const whoFromB = await askFar(b, ba, 'whoami.read');

        // Then - each was read by the name the other's book gave it, and the far call answered
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        expect(whoFromA).toStrictEqual({ device: 'studio' });
        expect(notes).toStrictEqual({ text: 'milk' });
        expect(whoFromB).toStrictEqual({ device: 'mini' });
    });

    // invariant: a key the door's book never paired is refused by ssh itself, before the link reads a byte of it, and no
    // handler of the door runs.
    test('testAKeyTheDoorNeverPairedIsRefusedBeforeTheLink', async () => {
        // Given - b, and a stranger that paired b though b never paired it
        const [, b] = await pairedBuilds();
        const stranger = await newMacOf('stranger', '0.42.0');
        await pairOf(stranger, b);

        // When - the stranger reaches b
        const dialed = await reachOf(stranger, b, b.name);

        // Then - b's door refused it while the keys were proved, and no handler ran
        expect(refusedByTheDoor(dialed)).toBe(true);
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: a Mac is dialed by the name its book gave it, and only the key paired under that name may answer: a door
    // that answers with any other key, even one this Mac trusts, is refused before this Mac's key signs, and a name the
    // book does not hold dials nothing.
    test('testADialIsAnsweredByTheKeyPairedUnderItsName', async () => {
        // Given - a pairs b and laptop
        const [a, b] = await pairedBuilds();
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(a, c);
        await pairOf(c, a);

        // When - a dials mini at laptop's door, a name it does not hold, and that name over the network
        const otherKey = await reachOf(a, c, b.name);
        const nobody = await reachOf(a, b, 'nobody');
        const network = await a.link.reach(background(), 'nobody', 'nowhere.invalid:47622');

        // Then - laptop's key is refused for mini, and the unknown name dials nothing, before any connection
        expect(otherKey.peer).toBeUndefined();
        expect(said(otherKey.refused)).toContain('another key');
        expect([nobody.peer, code(nobody.refused)]).toStrictEqual([undefined, unknown.code]);
        expect([network.peer, code(network.refused)]).toStrictEqual([undefined, unknown.code]);
    });

    // invariant: a Mac forgotten by the far door is refused at the next connection, though it was paired at the last.
    test('testAForgottenMacIsRefusedAtItsNextConnection', async () => {
        // Given - a reached b once
        const [a, b] = await pairedBuilds();
        const first = await reachOf(a, b, b.name);

        // When - b forgets a, and a reaches b again
        await forget(b, a.name);
        const again = await reachOf(a, b, b.name);

        // Then - the first passed and the second is refused by b's door
        expect(first.refused).toBeUndefined();
        expect(refusedByTheDoor(again)).toBe(true);
    });

    // invariant: a device key that breaks while the door signs the key exchange, before any key is proved, fails that one
    // handshake and is told, never the process: the door answers the next connection as before.
    test('testAKeyThatBreaksFailsOneHandshakeAndTheDoorServesOn', async () => {
        // Given - b's door tells what broke, and b's key breaks
        const broke: Error[] = [];
        const a = await newMacOf('studio', '0.42.0');
        const b = await newMacOf('mini', '0.42.0', {
            broke: (error) => {
                broke.push(error);
            },
        });
        await pairOf(a, b);
        await pairOf(b, a);
        b.key.breaks = true;

        // When - a reaches b, then b's key mends and a reaches b again
        const broken = await reachOf(a, b, b.name);
        const told = broke.map((one) => one.message);
        b.key.breaks = false;
        const mended = await reachOf(a, b, b.name);

        // Then - the first handshake failed and was told before the dialer heard it, and the second passed
        expect([broken.peer, broken.refused instanceof Error]).toStrictEqual([undefined, true]);
        expect(told.join('\n')).toContain('the enclave broke while it signed');
        expect([mended.peer === undefined, mended.refused]).toStrictEqual([false, undefined]);
    });
});
