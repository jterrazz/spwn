import { createPublicKey, verify } from 'node:crypto';
import { rmSync } from 'node:fs';

import { enclaveOf } from '../enclave.ts';
import { loadedDoor } from './__setup__/door.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const { door, state } = loadedDoor(temporaryFolder);
const mac = process.platform === 'darwin';

// value: the proofs of the real door that one system alone can make: a key of an enclave on macOS, none on Linux.
const onMacGuest = mac ? onGuest : describe.skip;
const onLinuxGuest = mac ? describe.skip : onGuest;

afterEach(settled);

afterAll(() => {
    rmSync(state, { force: true, recursive: true });
});

// value: whether a signature in ASN.1 is the one of a message by the key of a point of P-256.
function proves(point: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
    const key = createPublicKey({
        format: 'jwk',
        key: {
            crv: 'P-256',
            kty: 'EC',
            x: Buffer.from(point.subarray(1, 33)).toString('base64url'),
            y: Buffer.from(point.subarray(33, 65)).toString('base64url'),
        },
    });
    return verify('sha256', message, { dsaEncoding: 'der', key }, signature);
}

function valued(told: { readonly status: number } | { readonly value: Uint8Array }): Uint8Array {
    return 'value' in told ? told.value : new Uint8Array();
}

onGuest('enclave of the loaded door', () => {
    test('a sheet nobody can see settles its promise with nobody there, on both systems', async () => {
        // Given - the loaded door, in a session with no screen
        // When - the owner is asked twice
        const answered = [
            await door.enclave.ask('let phone in'),
            await door.enclave.ask('let phone in'),
        ];

        // Then - each asking is answered, and neither accepts
        expect(answered).toStrictEqual(['absent', 'absent']);
    });
});

onLinuxGuest('enclave of the loaded door on Linux', () => {
    test('a system with no enclave answers every act of a key unimplemented', () => {
        // Given - the loaded door on Linux
        // When - a key is made, restored and signed by
        const answered = [
            door.enclave.create(),
            door.enclave.public(Uint8Array.of(1, 2, 3)),
            door.enclave.sign(Uint8Array.of(1, 2, 3), Uint8Array.of(4)),
        ];

        // Then - each answers errSecUnimplemented
        expect(answered).toStrictEqual([{ status: -4 }, { status: -4 }, { status: -4 }]);
    });
});

onMacGuest('enclave of the loaded door on macOS', () => {
    test('a key made is restored from its wrapping in the program, and its signature is its own', () => {
        // Given - a key made through the loaded door, and a message
        const wrapping = valued(door.enclave.create());
        const message = new TextEncoder().encode('hello from this Mac');

        // When - its public point is read twice, the message signed, and a wrapping altered by one byte restored
        const points = [
            valued(door.enclave.public(wrapping)),
            valued(door.enclave.public(wrapping)),
        ];
        const signature = valued(door.enclave.sign(wrapping, message));
        const altered = Uint8Array.from(wrapping);
        altered[altered.length - 1] = (altered.at(-1) ?? 0) === 0 ? 1 : 0;
        const refused = door.enclave.public(altered);

        // Then - the point is one point of P-256, the signature proves the message, and the altered wrapping is refused
        expect([
            points[0]?.length,
            points[0]?.[0],
            Buffer.compare(points[0] ?? wrapping, points[1] ?? wrapping),
        ]).toStrictEqual([65, 4, 0]);
        expect([
            proves(points[0] ?? wrapping, message, signature),
            'status' in refused,
        ]).toStrictEqual([true, true]);
    });
});

describe('enclave', () => {
    test("the door's bytes are answered as values, its numbers as statuses, and anything else as a refusal", () => {
        // Given - an addon that answers bytes, one that answers a status, and one that answers neither
        const bytes = Uint8Array.of(4, 5, 6);
        const told = [bytes, -4, 3, 'bytes', undefined, new Uint8Array()].map((answer) =>
            enclaveOf({
                enclaveCreate: () => answer,
                enclavePublic: () => answer,
                enclaveSign: () => answer,
                presenceAsk: () => answer,
            }),
        );

        // When - each act of a key is asked of each
        const answered = told.map((enclave) => [
            enclave.create(),
            enclave.public(bytes),
            enclave.sign(bytes, bytes),
        ]);

        // Then - bytes are a value, a number below zero its own status, and the rest errSecDecode
        expect(answered).toStrictEqual(
            [
                { value: bytes },
                { status: -4 },
                ...[1, 2, 3, 4].map(() => ({ status: -26_275 })),
            ].map((one) => [one, one, one]),
        );
    });

    test('only the sheet that answered 0 accepts and only 1 declines: every other answer is nobody there', async () => {
        // Given - addons whose sheet settles 0, 1, 2 and 7, fails, and answers no promise at all
        const sheets = [
            async () => await Promise.resolve(0),
            async () => await Promise.resolve(1),
            async () => await Promise.resolve(2),
            async () => await Promise.resolve(7),
            async () => await Promise.reject(new Error('the sheet broke')),
            () => 0,
        ].map((presenceAsk) =>
            enclaveOf({
                enclaveCreate: () => -4,
                enclavePublic: () => -4,
                enclaveSign: () => -4,
                presenceAsk,
            }),
        );

        // When - the owner is asked through each
        const answered = await Promise.all(
            sheets.map(async (enclave) => await enclave.ask('let phone in')),
        );

        // Then - one accepts, one declines, and the four others saw nobody
        expect(answered).toStrictEqual([
            'accepted',
            'declined',
            'absent',
            'absent',
            'absent',
            'absent',
        ]);
    });
});
