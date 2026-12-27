import { rmSync } from 'node:fs';

import { fieldOf } from '../field.ts';
import { loadedDoor } from './__setup__/door.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const { door, state } = loadedDoor(temporaryFolder);

// value: Linux has no field, and a Mac would show one to whoever sits at it, so the real door is asked on Linux alone.
const onLinuxGuest = process.platform === 'darwin' ? describe.skip : onGuest;

afterEach(settled);

afterAll(() => {
    rmSync(state, { force: true, recursive: true });
});

onLinuxGuest('field of the loaded door on Linux', () => {
    test('a system with no field says none can be shown, and answers a refusal when it is asked', async () => {
        // Given - the loaded door of a system that has no field

        // When - it is asked whether it can show one, then for a value
        const answered = [await door.field.available(), await door.field.typed('a proof')];

        // Then - it says no, and refuses unimplemented
        expect(answered).toStrictEqual([false, { status: -4 }]);
    });
});

describe('field', () => {
    test('only 1 is a field that can be shown', async () => {
        // Given - an addon answering each word it could
        const told = [1, 0, 2, true, '1', undefined];

        // When - each is read
        const answered = await Promise.all(
            told.map(
                async (one) =>
                    await fieldOf({
                        vaultField: () => 0,
                        vaultFieldAvailable: () => one,
                    }).available(),
            ),
        );

        // Then - the one alone is a field
        expect(answered).toStrictEqual([true, false, false, false, false, false]);
    });

    test('bytes are a value, a number below zero its refusal, and anything else a refusal that repeats nothing', async () => {
        // Given - an addon answering bytes, a refusal, words that are neither, and a failure that says what was typed
        const bytes = Uint8Array.of(1, 2, 3);
        const answers: readonly (() => unknown)[] = [
            async () => await Promise.resolve(bytes),
            async () => await Promise.resolve(-89),
            () => -4,
            async () => await Promise.resolve(2),
            async () => await Promise.resolve('typed words'),
            async () => await Promise.reject(new Error('typed words')),
        ];

        // When - each is read
        const answered = await Promise.all(
            answers.map(
                async (vaultField) =>
                    await fieldOf({ vaultField, vaultFieldAvailable: () => 1 }).typed('a proof'),
            ),
        );

        // Then - the bytes are the addon's own, for the asker to overwrite, and no word of a failure is said
        expect(answered).toStrictEqual([
            { value: bytes },
            { status: -89 },
            { status: -4 },
            { status: -26_275 },
            { status: -26_275 },
            { status: -26_275 },
        ]);
        expect('value' in (answered[0] ?? {}) && Reflect.get(answered[0] ?? {}, 'value')).toBe(
            bytes,
        );
    });
});
