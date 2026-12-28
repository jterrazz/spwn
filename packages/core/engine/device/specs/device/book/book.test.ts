import { createHash } from 'node:crypto';

import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { storedOf } from '../../../__tests__/device/answers.ts';
import { device } from '../../../__tests__/device/lines.ts';
import {
    asked,
    brief,
    code,
    decoder,
    list,
    newMac,
    pair,
    paired,
    restarted,
    thrown as thrownBy,
    written,
} from '../../../__tests__/device/mac.ts';
import type { Mac } from '../../../__tests__/device/mac.ts';
import { rolledBack, unchecked, unknown, unpaired } from '../../../contract/modes.ts';

const context = background();
const encoder = new TextEncoder();

// value: the digest of the book the memory holds, its generation and its entries, as a head anchors it.
async function digest(mac: Mac): Promise<string> {
    const stored = storedOf(decoder.decode(await written(mac)));
    return createHash('sha256')
        .update(marshal({ generation: stored.generation, devices: stored.devices }))
        .digest('hex');
}

async function pairCode(mac: Mac, name: string): Promise<string> {
    const { error } = await pair(mac, name, device(), '');
    return code(error);
}

async function forgetCode(mac: Mac, name: string): Promise<string> {
    const { error } = await asked(mac, 'devices.forget', { device: name });
    return code(error);
}

describe('book', () => {
    test('testABookWrittenBackFromBeforeAForgettingIsTrustedNowhere', async () => {
        // Given - a Mac that paired a phone and a tablet, then forgot the phone
        let mac = newMac();
        const phone = device();
        const tablet = device();
        await paired(mac, 'phone', phone);
        await paired(mac, 'tablet', tablet);
        const before = await written(mac);
        const [was] = mac.anchor.head();
        const forgot = await asked(mac, 'devices.forget', { device: 'phone' });
        const [now] = mac.anchor.head();

        // When - the book from before is written back, while the engine runs, then after a restart
        mac.shelf.plant('device.book', 'book', before);
        const running = await asked(mac, 'devices.list', {});
        mac = restarted(mac);
        const listing = await list(mac);
        const admitted = [
            await thrownBy(async () => await mac.brick.admit(context, phone, 'machines')),
            await thrownBy(async () => await mac.brick.admit(context, tablet, 'machines')),
        ];
        const row = await paired(mac, 'tablet', tablet);
        const after = await list(mac);

        // Then - the forgetting moved the generation, the copy is refused, trusted nowhere, and a pairing starts again
        expect([forgot.error, now.generation]).toStrictEqual([undefined, was.generation + 1n]);
        expect(code(running.error)).toBe(rolledBack.code);
        expect(brief(listing)).toStrictEqual([0, 2, true, false]);
        expect(admitted).toStrictEqual([unpaired.code, unpaired.code]);
        expect([brief(after), after.devices]).toStrictEqual([[1, 0, false, false], [row]]);
    });

    test('testABookAndItsHeadPutBackTogetherAreRefusedWhileTheEngineRuns', async () => {
        // Given - a Mac that paired two devices, then forgot one, and the book and head from before put back
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        await paired(mac, 'tablet', device());
        const before = await written(mac);
        const [was] = mac.anchor.head();
        await asked(mac, 'devices.forget', { device: 'phone' });
        mac.shelf.plant('device.book', 'book', before);
        mac.anchor.plant(was);
        const reasons = mac.presence.reasons.length;
        const calls: readonly (readonly [string, unknown])[] = [
            ['devices.list', {}],
            ['devices.show', { device: 'phone' }],
            ['devices.pair', { key: device(), name: 'laptop' }],
            ['devices.forget', { device: 'tablet' }],
        ];

        // When - every call of the book is asked, and the forgotten phone asks
        const codes: string[] = [];
        for (const [name, input] of calls) {
            const { error } = await asked(mac, name, input);
            codes.push(code(error));
        }
        const admitted = await thrownBy(
            async () => await mac.brick.admit(context, phone, 'machines'),
        );

        // Then - each is refused as rolled back, the phone is not let in, and the owner was asked nothing
        expect(codes).toStrictEqual([
            rolledBack.code,
            rolledBack.code,
            rolledBack.code,
            rolledBack.code,
        ]);
        expect([admitted, mac.presence.reasons.length - reasons]).toStrictEqual([unpaired.code, 0]);
    });

    test('testABookAndItsHeadPutBackTogetherAreRefusedWhileTheEngineRuns: a head put back alone', async () => {
        // Given - a Mac that paired twice, and the head of the first pairing put back alone
        const alone = newMac();
        await paired(alone, 'phone', device());
        const [first] = alone.anchor.head();
        await paired(alone, 'tablet', device());
        alone.anchor.plant(first);

        // When - the book is listed
        const listed = await asked(alone, 'devices.list', {});

        // Then - it is refused as rolled back
        expect(code(listed.error)).toBe(rolledBack.code);
    });

    test('testABookThatCannotBeReadIsTrustedNowhereAndStartsAgainAtThePairing', async () => {
        // Given - a Mac that paired a phone, and its book damaged
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        mac.shelf.plant(
            'device.book',
            'book',
            encoder.encode('{"kind":"device-book","generation":"one"}'),
        );

        // When - the book is listed, the phone asks, and the phone is paired again
        const listing = await list(mac);
        const admitted = await thrownBy(
            async () => await mac.brick.admit(context, phone, 'machines'),
        );
        const again = await pair(mac, 'phone', phone, '');
        const after = await list(mac);

        // Then - the damaged book trusts nobody, and the pairing starts it again
        expect([listing.changed, listing.devices.length, admitted]).toStrictEqual([
            true,
            0,
            unpaired.code,
        ]);
        expect([again.error, after.changed, after.devices.length]).toStrictEqual([
            undefined,
            false,
            1,
        ]);
    });

    test('a book edited outside Spwn is trusted nowhere though it stands at the generation of its head', async () => {
        // Given - a Mac that paired a phone, and its book edited in place, the generation untouched
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        const edited = decoder
            .decode(await written(mac))
            .replace('"name":"phone"', '"name":"mini"');
        mac.shelf.plant('device.book', 'book', encoder.encode(edited));

        // When - the book is listed, and the phone asks
        const listing = await list(mac);
        const admitted = await thrownBy(
            async () => await mac.brick.admit(context, phone, 'machines'),
        );

        // Then - its digest is not the head's, so it trusts nobody
        expect([brief(listing), admitted]).toStrictEqual([[0, 1, true, false], unpaired.code]);
    });

    test('a device of a book edited outside Spwn is forgotten by no one, and the head stays', async () => {
        // Given - a Mac that paired a phone, and its book edited in place so that it holds a mini the Mac never paired
        const mac = newMac();
        await paired(mac, 'phone', device());
        const edited = decoder
            .decode(await written(mac))
            .replace('"name":"phone"', '"name":"mini"');
        mac.shelf.plant('device.book', 'book', encoder.encode(edited));
        const before = mac.anchor.head();
        const { writes } = mac.anchor;

        // When - the mini is forgotten
        const forgot = await asked(mac, 'devices.forget', { device: 'mini' });

        // Then - it is unknown, nothing is written, and the head is the one the Mac wrote
        expect([code(forgot.error), mac.anchor.writes - writes]).toStrictEqual([unknown.code, 0]);
        expect(mac.anchor.head()).toStrictEqual(before);
    });

    test('testALockedKeychainChecksNothingAndWritesNothing', async () => {
        // Given - a Mac that paired a phone, and its keychain locked
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        mac.anchor.locked = true;

        // When - the book is listed, changed and asked, locked, then with the head unreadable alone, then unlocked
        const locked = await list(mac);
        const lockedCodes = [
            await pairCode(mac, 'tablet'),
            await forgetCode(mac, 'phone'),
            await thrownBy(async () => await mac.brick.admit(context, phone, 'machines')),
        ];
        mac.anchor.locked = false;
        mac.anchor.unreadable = true;
        const reasons = mac.presence.reasons.length;
        const { writes } = mac.anchor;
        const unreadCodes = [await pairCode(mac, 'tablet'), await forgetCode(mac, 'phone')];
        const asking = [mac.presence.reasons.length - reasons, mac.anchor.writes - writes];
        mac.anchor.unreadable = false;
        const unlocked = await list(mac);

        // Then - nothing is checked, asked or written until the keychain answers
        expect(brief(locked)).toStrictEqual([0, 1, false, true]);
        expect(lockedCodes).toStrictEqual([unchecked.code, unchecked.code, unpaired.code]);
        expect([unreadCodes, asking]).toStrictEqual([
            [unchecked.code, unchecked.code],
            [0, 0],
        ]);
        expect([unlocked.unchecked, unlocked.devices.length]).toStrictEqual([false, 1]);
    });

    test('testTheHeadIsWrittenBeforeTheBook', async () => {
        // Given - a Mac that paired a phone, and a keychain that reads the memory as it writes
        const mac = newMac();
        await paired(mac, 'phone', device());
        const before = await written(mac);
        let seen: Uint8Array = new Uint8Array();
        mac.anchor.onWrite = async () => {
            seen = await written(mac);
        };

        // When - a tablet is paired
        await paired(mac, 'tablet', device());

        // Then - the book had not moved when its head was written
        expect(decoder.decode(seen)).toBe(decoder.decode(before));
    });

    test('testTheGenerationStopsAtTheLastAndAHeadPastItAnchorsNothing', async () => {
        // Given - a Mac whose book and head stand at the last generation
        const mac = newMac();
        await paired(mac, 'phone', device());
        const last = 2n ** 53n;
        const at = decoder
            .decode(await written(mac))
            .replace('"generation":"1"', '"generation":"9007199254740992"');
        mac.shelf.plant('device.book', 'book', encoder.encode(at));
        mac.anchor.plant({ digest: await digest(mac), generation: last });

        // When - it is listed, a tablet is paired, and a head past the last is planted
        const atLast = await list(mac);
        await paired(mac, 'tablet', device());
        const [head] = mac.anchor.head();
        const two = await list(mac);
        mac.anchor.plant({ digest: head.digest, generation: last + 1n });
        const past = await list(mac);

        // Then - the generation stays at the last, the digest tells two books apart, and a head past it anchors nothing
        expect([atLast.changed, atLast.devices.length]).toStrictEqual([false, 1]);
        expect(head.generation).toBe(last);
        expect([two.changed, two.devices.length]).toStrictEqual([false, 2]);
        expect([past.changed, past.devices.length]).toStrictEqual([true, 0]);
    });
});
