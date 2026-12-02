import { createHash } from 'node:crypto';

import { marshal } from '../../../../../kernel/call/json.ts';
import { given, nameNeeded } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { absent, compose, declined } from '../../../composition.ts';
import {
    badChannels,
    badKey,
    badName,
    duplicate,
    noKey,
    noPresence,
    ownKey,
    presenceRefused,
    rolledBack,
    unchecked,
    unknown,
    unpaired,
} from '../../../contract/device.ts';
import type { Forgot, Listing, Shown } from '../../../contract/device.ts';
import { Anchor, clock, device, Key, Presence } from '../__setup__/fake.ts';
import {
    ask,
    asked,
    blob,
    code,
    decoder,
    families,
    list,
    newMac,
    pair,
    paired,
    restarted,
    thrown as thrownBy,
    written,
} from '../__setup__/mac.ts';
import type { Mac } from '../__setup__/mac.ts';

const context = background();
const encoder = new TextEncoder();

function brief(listing: Listing): readonly [number, number, boolean, boolean] {
    return [listing.devices.length, listing.broken.length, listing.changed, listing.unchecked];
}

describe('pairing', () => {
    test('testADeviceIsPairedByItsKeyAndKnownByItsFingerprintAlone', async () => {
        // Given - a Mac, and a phone's key
        const mac = newMac();
        const phone = device();

        // When - the phone is paired, the book listed and this Mac shown
        const row = await paired(mac, 'phone', phone);
        const listing = await list(mac);
        const own = await mac.key.public(context);
        const said = [JSON.stringify(listing), JSON.stringify(row)];
        const rows = await mac.shelf.all(context);
        const shown = await asked(mac, 'devices.show', {});

        // Then - the device is known by its fingerprint and every channel, and no key is printed or kept
        expect([
            row.fingerprint.startsWith('SHA256:'),
            row.fingerprint.length,
            row.paired,
        ]).toStrictEqual([true, 'SHA256:'.length + 43, '2026-11-30T06:00:00Z']);
        expect(row.channels).toStrictEqual(['devices', 'machines', 'needs']);
        expect([listing.devices, brief(listing)]).toStrictEqual([[row], [1, 0, false, false]]);
        expect(said.some((one) => one.includes(blob(phone)) || one.includes(blob(own)))).toBe(
            false,
        );
        expect(rows.some((one) => decoder.decode(one.document).includes(blob(phone)))).toBe(false);
        const shownMac = shown.out as Shown;
        expect([
            shown.error,
            shownMac.this,
            shownMac.fingerprint === listing.fingerprint,
            listing.fingerprint !== '',
        ]).toStrictEqual([undefined, true, true, true]);
    });

    test('testAPairingIsRefusedByTheRuleItBreaksAndWritesNothing', async () => {
        // Given - a Mac that paired a phone for one channel
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone, 'machines');
        const own = await mac.key.public(context);
        const privateKey = `-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END OPENSSH PRIVATE KEY-----`;
        const refusals: readonly (readonly [string, string, string, string, string])[] = [
            ['a name with a capital', 'Phone2', device(), '', badName.code],
            ['a name that reaches a path', '../mini', device(), '', badName.code],
            ['a private key', 'tablet', privateKey, '', badKey.code],
            [
                'a key with a byte left over',
                'tablet',
                `ssh-ed25519 ${blob(device())}AA==`,
                '',
                badKey.code,
            ],
            [
                'a key of another type',
                'tablet',
                'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ==',
                '',
                badKey.code,
            ],
            [
                'a channel the program has not',
                'tablet',
                device(),
                'machines,vault',
                badChannels.code,
            ],
            ['a channel named twice', 'tablet', device(), 'needs,needs', badChannels.code],
            ['a name already paired', 'phone', device(), '', duplicate.code],
            ['a key already paired, under another name', 'tablet', phone, '', duplicate.code],
            ["this Mac's own key", 'itself', own, '', ownKey.code],
        ];

        // When - each pairing is asked
        const seen: string[] = [];
        for (const [why, name, key, channels, wanted] of refusals) {
            const { writes } = mac.anchor;
            const { error } = await pair(mac, name, key, channels);
            const listing = await list(mac);
            const told = error instanceof Error ? error.message : '';
            seen.push(
                code(error) === wanted &&
                    !told.includes('PRIVATE') &&
                    mac.anchor.writes === writes &&
                    listing.devices.length === 1
                    ? ''
                    : `${why}: ${String(error)}`,
            );
        }

        // Then - each is refused by its rule, repeats no key, and writes nothing
        expect(seen.filter((one) => one !== '')).toStrictEqual([]);
    });

    test('testTheOwnerIsAskedAtThisMacForEveryPairing', async () => {
        // Given - a Mac whose owner declines, then is not there
        const mac = newMac();
        const phone = device();
        mac.presence.answer = declined;
        const refused = await pair(mac, 'phone', phone, '');
        mac.presence.answer = absent;
        const nobody = await pair(mac, 'phone', phone, '');
        const before = [mac.anchor.writes, mac.key.signed, (await list(mac)).devices.length];

        // When - he accepts two pairings
        mac.presence.answer = 'accepted';
        const row = await paired(mac, 'phone', phone);
        await paired(mac, 'tablet', device());

        // Then - nothing he did not accept wrote or sealed, and each ask named the device by its fingerprint alone
        expect([code(refused.error), code(nobody.error)]).toStrictEqual([
            presenceRefused.code,
            noPresence.code,
        ]);
        expect(before).toStrictEqual([0, 0, 0]);
        const third = mac.presence.reasons[2] ?? '';
        expect([
            mac.presence.reasons.length,
            third.includes(`phone (${row.fingerprint})`),
            third.includes(blob(phone)),
        ]).toStrictEqual([4, true, false]);
    });

    test('testAMacWithNoDeviceKeyPairsNothing', async () => {
        // Given - a brick composed with no door to this Mac
        const brick = compose({ clock, families: () => families, shelf: inProcess() });
        const ctx = given(context);

        // When - a device is paired, and the book listed
        const pairing = await ask(brick.calls, ctx, 'devices.pair', {
            key: device(),
            name: 'phone',
        });
        const listed = await ask(brick.calls, ctx, 'devices.list', {});

        // Then - nothing is paired, for want of a key, and the book lists no key and no device
        expect(code(pairing.error)).toBe(noKey.code);
        const listing = listed.out as Listing;
        expect([listed.error, listing.fingerprint, listing.devices.length]).toStrictEqual([
            undefined,
            '',
            0,
        ]);
    });

    test('testAnEntryWhoseSealFailsIsTrustedNowhereAndGivesWayWhenPairedAgain', async () => {
        // Given - a Mac that paired a phone, and a book and head another key wrote
        const mac = newMac();
        await paired(mac, 'phone', device());
        const forged = new Key();
        const other = {
            anchor: new Anchor(),
            key: forged,
            presence: new Presence(),
            shelf: inProcess(),
        };
        const otherBrick = compose({ ...other, clock, families: () => families });
        const intruder = device();
        const handed = await ask(otherBrick.calls, context, 'devices.pair', {
            channels: '',
            key: intruder,
            name: 'intruder',
        });
        const [head] = other.anchor.head();
        const [book] = await other.shelf.get(context, 'device.book', 'book');
        mac.shelf.plant('device.book', 'book', book);
        mac.anchor.plant(head);

        // When - the book is listed, the intruder asks, and a device is paired under its name
        const listing = await list(mac);
        const admitted = await thrownBy(
            async () => await mac.brick.admit(context, intruder, 'machines'),
        );
        const again = await pair(mac, 'intruder', device(), '');
        const after = await list(mac);

        // Then - its entry is broken and admits nobody, and gives way to the pairing
        expect(handed.error).toBeUndefined();
        expect([brief(listing), listing.broken[0]?.name]).toStrictEqual([
            [0, 1, false, false],
            'intruder',
        ]);
        expect([admitted, again.error, brief(after)]).toStrictEqual([
            unpaired.code,
            undefined,
            [1, 0, false, false],
        ]);
    });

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
            codes.push(code((await asked(mac, name, input)).error));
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

    test('testALockedKeychainChecksNothingAndWritesNothing', async () => {
        // Given - a Mac that paired a phone, and its keychain locked
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        mac.anchor.locked = true;

        // When - the book is listed, changed and asked, locked, then with the head unreadable alone, then unlocked
        const locked = await list(mac);
        const lockedCodes = [
            code((await pair(mac, 'tablet', device(), '')).error),
            code((await asked(mac, 'devices.forget', { device: 'phone' })).error),
            await thrownBy(async () => await mac.brick.admit(context, phone, 'machines')),
        ];
        mac.anchor.locked = false;
        mac.anchor.unreadable = true;
        const reasons = mac.presence.reasons.length;
        const { writes } = mac.anchor;
        const unreadCodes = [
            code((await pair(mac, 'tablet', device(), '')).error),
            code((await asked(mac, 'devices.forget', { device: 'phone' })).error),
        ];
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
        let seen = new Uint8Array();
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

    test('testAForgottenDeviceReachesNothing', async () => {
        // Given - a Mac that paired a phone, which it admits
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone);
        const before = await thrownBy(
            async () => await mac.brick.admit(context, phone, 'machines'),
        );

        // When - the phone is forgotten with no word, a device never paired is forgotten, then the phone at last
        const unconfirmed = await ask(mac.brick.calls, context, 'devices.forget', {
            device: 'phone',
        });
        const never = await asked(mac, 'devices.forget', { device: 'tablet' });
        const forgot = await asked(mac, 'devices.forget', { device: 'phone' });
        const admitted = await thrownBy(
            async () => await mac.brick.admit(context, phone, 'machines'),
        );
        const shown = await asked(mac, 'devices.show', { device: 'phone' });

        // Then - the word is asked, the unknown refused, and the forgotten phone reaches nothing
        expect([before, code(unconfirmed.error), code(never.error)]).toStrictEqual([
            '',
            nameNeeded.code,
            unknown.code,
        ]);
        expect([forgot.error, (forgot.out as Forgot).name]).toStrictEqual([undefined, 'phone']);
        expect([admitted, code(shown.error)]).toStrictEqual([unpaired.code, unknown.code]);
    });

    test('testThisMacIsShownWithEveryChannelADeviceMayBePairedFor', async () => {
        // Given - a Mac
        const mac = newMac();

        // When - this Mac is shown
        const { error, out } = await asked(mac, 'devices.show', {});

        // Then - it is this Mac, with every channel of the program
        const shown = out as Shown;
        expect([error, shown.this, shown.channels]).toStrictEqual([undefined, true, [...families]]);
    });
});

// value: the digest of the book the memory holds, its generation and its entries, as a head anchors it.
async function digest(mac: Mac): Promise<string> {
    const read = JSON.parse(decoder.decode(await written(mac))) as {
        readonly devices: unknown;
        readonly generation: string;
    };
    return createHash('sha256')
        .update(marshal({ generation: read.generation, devices: read.devices }))
        .digest('hex');
}
