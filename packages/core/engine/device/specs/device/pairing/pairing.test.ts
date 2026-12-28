import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { given, nameNeeded } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Anchor } from '../../../__tests__/device/anchor.adapter.ts';
import { assertForgot, assertListing, assertShown } from '../../../__tests__/device/answers.ts';
import { clock } from '../../../__tests__/device/fake.ts';
import { Key } from '../../../__tests__/device/key.ts';
import { device, privateKey } from '../../../__tests__/device/lines.ts';
import {
    ask,
    asked,
    blob,
    brief,
    code,
    decoder,
    families,
    list,
    newMac,
    pair,
    paired,
    thrown as thrownBy,
} from '../../../__tests__/device/mac.ts';
import { Presence } from '../../../__tests__/device/presence.ts';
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
    unknown,
    unpaired,
} from '../../../contract/modes.ts';

const context = background();

describe('pairing', () => {
    test('a pairing lends the turn of its act for as long as the owner is asked, and writes once it is back', async () => {
        // Given - a Mac whose owner is asked, and an act that says when its turn is lent
        const mac = newMac();
        const said: string[] = [];
        const acting = steppingOn(given(background()), async (part) => {
            const before = await mac.shelf.all(context);
            const ended = await part();
            const after = await mac.shelf.all(context);
            said.push(`lent ${String(before.length)}`, `back ${String(after.length)}`);
            return ended;
        });

        // When - a phone is paired
        const input = { channels: '', key: device(), name: 'phone' };
        const { error } = await ask(mac.brick.calls, acting, 'devices.pair', input);

        // Then - it is in the book, which held nothing while the turn was lent
        expect([error, said]).toStrictEqual([undefined, ['lent 0', 'back 0']]);
        expect(brief(await list(mac))).toStrictEqual([1, 0, false, false]);
    });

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
            row.channels,
        ]).toStrictEqual([
            true,
            'SHA256:'.length + 43,
            '2026-11-30T06:00:00Z',
            ['devices', 'machines', 'needs'],
        ]);
        expect([listing.devices, brief(listing)]).toStrictEqual([[row], [1, 0, false, false]]);
        expect(said.some((one) => one.includes(blob(phone)) || one.includes(blob(own)))).toBe(
            false,
        );
        expect(rows.some((one) => decoder.decode(one.document).includes(blob(phone)))).toBe(false);
        assertShown(shown.out);
        expect([
            shown.error,
            shown.out.this,
            shown.out.fingerprint === listing.fingerprint,
            listing.fingerprint !== '',
        ]).toStrictEqual([undefined, true, true, true]);
    });

    test('testAPairingIsRefusedByTheRuleItBreaksAndWritesNothing', async () => {
        // Given - a Mac that paired a phone for one channel
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone, 'machines');
        const own = await mac.key.public(context);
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
        const before = await list(mac);
        const unasked = [mac.anchor.writes, mac.key.signed, before.devices.length];

        // When - he accepts two pairings
        mac.presence.answer = 'accepted';
        const row = await paired(mac, 'phone', phone);
        await paired(mac, 'tablet', device());

        // Then - nothing he did not accept wrote or sealed, and each ask named the device by its fingerprint alone
        expect([code(refused.error), code(nobody.error)]).toStrictEqual([
            presenceRefused.code,
            noPresence.code,
        ]);
        expect(unasked).toStrictEqual([0, 0, 0]);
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
        assertListing(listed.out);
        expect([listed.error, listed.out.fingerprint, listed.out.devices.length]).toStrictEqual([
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
        assertForgot(forgot.out);
        expect([forgot.error, forgot.out.name]).toStrictEqual([undefined, 'phone']);
        expect([admitted, code(shown.error)]).toStrictEqual([unpaired.code, unknown.code]);
    });

    test("this Mac's device key is its public line alone, which another Mac pairs it by, and nothing of its private half", async () => {
        // Given - a Mac, its key's public line, and what its private half is written as
        const mac = newMac();
        const own = await mac.key.public(context);
        const secrets = mac.key.secrets();

        // When - its device key is asked, and this Mac shown
        const { error, out } = await asked(mac, 'devices.key', {});
        const shown = await asked(mac, 'devices.show', {});
        const said = JSON.stringify(out);

        // Then - the answer is the public line and its fingerprint, the one shown, and holds no word of the private half
        assertShown(shown.out);
        expect(error).toBeUndefined();
        expect(out).toStrictEqual({ fingerprint: shown.out.fingerprint, key: own, made: false });
        expect(own.startsWith('ecdsa-sha2-nistp256 ')).toBe(true);
        expect([secrets.length > 2, secrets.filter((one) => said.includes(one))]).toStrictEqual([
            true,
            [],
        ]);
        expect(mac.key.signed).toBe(0);
    });

    test('a Mac with no device key answers none to devices key, in the refusal no-key', async () => {
        // Given - a Mac whose enclave makes no key, and a brick composed with no door to this Mac
        const mac = newMac();
        mac.key.taken = false;
        const doorless = compose({ clock, families: () => families, shelf: inProcess() });

        // When - each is asked its device key
        const keyless = await asked(mac, 'devices.key', {});
        const none = await ask(doorless.calls, given(context), 'devices.key', {});

        // Then - both are refused no-key, with nothing answered
        expect([code(keyless.error), keyless.out, code(none.error), none.out]).toStrictEqual([
            noKey.code,
            undefined,
            noKey.code,
            undefined,
        ]);
    });

    test('a Mac with no device key pairs nothing, and lists no device and no fingerprint of its own', async () => {
        // Given - a Mac whose enclave makes no key
        const mac = newMac();
        mac.key.taken = false;

        // When - it is listed, a phone is paired, and it is listed again
        const before = await list(mac);
        const refused = await pair(mac, 'phone', device(), 'machines');
        const after = await list(mac);

        // Then - the pairing is refused no-key, nothing is sealed, and the list is empty as it was
        const empty = {
            broken: [],
            changed: false,
            devices: [],
            fingerprint: '',
            unchecked: false,
        };
        expect([code(refused.error), refused.out, mac.anchor.writes]).toStrictEqual([
            noKey.code,
            undefined,
            0,
        ]);
        expect([before, after]).toStrictEqual([empty, empty]);
    });

    test('testThisMacIsShownWithEveryChannelADeviceMayBePairedFor', async () => {
        // Given - a Mac
        const mac = newMac();

        // When - this Mac is shown
        const { error, out } = await asked(mac, 'devices.show', {});

        // Then - it is this Mac, with every channel of the program
        assertShown(out);
        expect([error, out.this, out.channels]).toStrictEqual([undefined, true, [...families]]);
    });
});
