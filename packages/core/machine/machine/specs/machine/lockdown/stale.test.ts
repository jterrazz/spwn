import { existsSync, writeFileSync } from 'node:fs';

import { cleared, guest, stock } from '../../../__tests__/machine/lockdown/closed.ts';
import { closed } from '../../../internal/infrastructure/own/closing.ts';
import { stale } from '../../../internal/infrastructure/own/stale.ts';

afterEach(cleared);

describe('stale', () => {
    test('a session that opens with a password macOS refuses is read so, by one try', () => {
        // Given - a guest Spwn closed, whose password a person then changed another way, nobody at its screen
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('password'), 'owner');
        writeFileSync(one.at('hash'), 'owner');
        writeFileSync(one.at('wrong'), '');

        // When - it is read
        const [exit] = one.run(stale);

        // Then - refused, tried once
        expect([exit, one.read('wrong').trim().split('\n').length]).toStrictEqual([0, 1]);
    });

    test('a guest that is only slow, its session still to open with the right password, supports nothing', () => {
        // Given - a guest Spwn closed, nobody at its screen yet
        const one = guest('admin');
        one.run(closed);

        // When - it is read
        const [exit] = one.run(stale);

        // Then - nothing said of its password
        expect(exit).toBe(3);
    });

    test.each([
        ['whose user admin is at the screen', 'admin', 'screen', 'admin'],
        ['that signs another user in by itself', 'ada', 'screen', 'root'],
        ['whose account macOS holds locked', 'admin', 'locked', ''],
        ['whose setting cannot be read', 'admin', 'unread', ''],
    ])('a guest %s supports nothing, and no password is tried', (_what, login, file, holds) => {
        // Given - a guest whose session opens with a password that is not the account's
        const one = guest(login);
        writeFileSync(one.at('password'), 'owner');
        writeFileSync(one.at('hash'), 'owner');
        writeFileSync(one.at('kcpassword'), Buffer.from(stock, 'hex'));
        writeFileSync(one.at(file), holds);

        // When - it is read
        const [exit] = one.run(stale);

        // Then - nothing said, nothing counted against the account
        expect([exit, existsSync(one.at('wrong'))]).toStrictEqual([3, false]);
    });
});
