import { chmodSync, rmSync, statSync, writeFileSync } from 'node:fs';

import {
    cleared,
    fresh,
    guest,
    kept,
    masked,
    stock,
} from '../../../__tests__/machine/lockdown/closed.ts';
import { barred, closed, heard, laid } from '../../../internal/infrastructure/own/closing.ts';

afterEach(cleared);

// value: `admin` as Spwn masks it, which ends as the image's own does and is filled otherwise after its end.
const publicly = '1ced3f4abcbcddeaa3b91f7d';

describe('closing', () => {
    test('the public password is refused once closed, and the new one is held for root and by the automatic session alone', () => {
        // Given - a guest the public password opens, with an automatic session
        const one = guest('admin');

        // When - it is closed, then closed again
        const ran = [one.run(closed), one.run(closed)];

        // Then - refused, the new password masked for the session, in no word of a command, the second closing writing nothing
        expect([
            ran,
            one.read('password'),
            one.read('db/secret'),
            kept(one),
            one.read('keychain').includes(`-o admin -p ${fresh} `),
            one.read('words').includes(fresh),
        ]).toStrictEqual([
            [
                [0, 'session\nuntold'],
                [0, 'untold'],
            ],
            fresh,
            fresh,
            masked,
            true,
            false,
        ]);
    });

    test.each([
        ['before anything is written', "trap '' HUP INT TERM"],
        ['once the new password is kept', '/bin/mv -f "$held.spwn" "$held" || exit 1'],
        ['once one record of the password is left', '"$untold" && single || exit 1'],
        ['once the session is given it', 'then follow || exit 1; fi'],
        ['as the account takes it', '"$1" "$new" | /usr/bin/dscl -q . 2>&1)'],
        ['once the account took it', 'then change admin; fi'],
        ['once the keychain follows', 'if mine; then keychain admin; fi'],
    ])('a closing cut %s is ended by the next one, with nothing lost', (_when, cut) => {
        // Given - a guest whose first closing is cut there
        const one = guest('admin');
        const first = one.run(closed, cut)[0];

        // When - the next start closes it
        const [exit, said] = one.run(closed);

        // Then - refused, the one password in the account, for root and in the session; the keychain followed; still to tell; few wrong passwords tried
        expect([
            first,
            exit,
            said.includes('untold'),
            one.read('password'),
            one.read('db/secret'),
            kept(one),
            one.read('keychain').includes(fresh),
            one.read('wrong').trim().split('\n').length <= 3,
        ]).toStrictEqual([9, 0, true, fresh, fresh, masked, true, true]);
    });

    test('a guest whose session was given the new password before the account took it says so, so it is restarted', () => {
        // Given - a guest cut there
        const one = guest('admin');
        one.run(closed, 'then follow || exit 1; fi');

        // When - it is closed by the key, then once more
        const said = [one.run(closed)[1], one.run(closed)[1]].map((words) =>
            words.includes('session'),
        );

        // Then - said once
        expect(said).toStrictEqual([true, false]);
    });

    test('a guest an earlier cut left with two records that differ is closed all the same', () => {
        // Given - a guest whose Enclave holds the password Spwn kept, and whose hash still holds the public one
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('hash'), 'admin');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - closed, by the password kept
        expect([exit, one.read('password'), one.has('hash')]).toStrictEqual([0, fresh, [false]]);
    });

    test('a guest cut as its account takes the password no longer opens with the public one, whoever it signs in', () => {
        // Given - a guest whose automatic session is of another user
        const one = guest('ada');

        // When - it is cut there
        one.run(closed, '"$1" "$new" | /usr/bin/dscl -q . 2>&1)');

        // Then - one record left, the new password's
        expect([one.read('password'), one.has('hash')]).toStrictEqual([fresh, [false]]);
    });

    test('a guest already closed is asked one wrong password at a start, and none by a second try', () => {
        // Given - a guest closed
        const one = guest('admin');
        one.run(closed);
        rmSync(one.at('wrong'));

        // When - it is started
        one.run(closed);

        // Then - the public one, once
        expect(one.read('wrong')).toBe('admin\n');
    });

    test('an account macOS holds locked is never read as closed, and nothing changes', () => {
        // Given - a new guest whose account is held locked
        const one = guest('admin');
        writeFileSync(one.at('locked'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - said locked, everything as it was
        expect([exit, one.read('password'), kept(one), one.has('db/secret')]).toStrictEqual([
            4,
            'admin',
            stock,
            [false],
        ]);
    });

    test('a guest that does not say whether it signs admin in by itself keeps its password, and nothing is lost', () => {
        // Given - a guest whose setting cannot be read
        const one = guest('admin');
        writeFileSync(one.at('unread'), '');

        // When - it is closed, then again once the setting is read
        const refused = one.run(closed)[0];
        const before = [one.read('password'), kept(one)];
        rmSync(one.at('unread'));
        const then = one.run(closed)[0];

        // Then - nothing changed, then closed
        expect([refused, before, then, kept(one)]).toStrictEqual([5, ['admin', stock], 0, masked]);
    });

    test('the read that fails once the account took the password loses nothing either', () => {
        // Given - a guest closed whose session was then given another password, and whose setting cannot be read
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('kcpassword'), Buffer.from(stock, 'hex'));
        writeFileSync(one.at('unread'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - refused, the password still kept for root
        expect([exit, one.read('db/secret')]).toStrictEqual([5, fresh]);
    });

    test('a password of its owner stands, and what Spwn held is dropped', () => {
        // Given - a guest Spwn closed, whose owner then changed its password by macOS
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('password'), 'owner');
        writeFileSync(one.at('hash'), 'owner');

        // When - it is started twice
        const ran = [one.run(closed), one.run(closed)];

        // Then - closed each time, the owner's password as it was
        expect([ran, one.read('password'), one.has('db/secret', 'db/untold')]).toStrictEqual([
            [
                [0, ''],
                [0, ''],
            ],
            'owner',
            [false, false],
        ]);
    });

    test('a directory that answers nothing proves nothing, and drops nothing', () => {
        // Given - a guest Spwn closed, whose directory answers nothing
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('away'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - neither open nor refused, the password still kept
        expect([exit, one.read('db/secret')]).toStrictEqual([2, fresh]);
    });

    test('a directory that does not judge the password Spwn holds proves nothing, whatever it says of the public one', () => {
        // Given - a guest Spwn closed, whose directory does not answer for the password held
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('mute'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - not proved, the password still kept
        expect([exit, one.read('db/secret')]).toStrictEqual([2, fresh]);
    });

    test('a guest that takes the public password beside the new one is said open', () => {
        // Given - a guest Spwn closed that still opens with the public password
        const one = guest('admin');
        one.run(closed);
        writeFileSync(one.at('both'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - open
        expect(exit).toBe(3);
    });

    test('a password macOS keeps is said open, and its automatic session is left as it was', () => {
        // Given - a guest whose account keeps its password whatever is asked
        const one = guest('admin');
        writeFileSync(one.at('stuck'), '');

        // When - it is closed
        const [exit] = one.run(closed);

        // Then - open, the session as it was
        expect([exit, kept(one)]).toStrictEqual([3, publicly]);
    });

    test('a guest that signs another user in by itself has that session left alone', () => {
        // Given - a guest whose automatic session is of another user
        const one = guest('ada');

        // When - it is closed
        const ran = one.run(closed);

        // Then - closed, the session and the keychain as they were, the password kept for root
        expect([ran, kept(one), one.has('keychain'), one.read('db/secret')]).toStrictEqual([
            [0, 'untold'],
            stock,
            [false],
            fresh,
        ]);
    });

    test('its owner sets a password of his own by the command laid in it, and the next starts leave it', () => {
        // Given - a guest Spwn closed
        const one = guest('admin');
        one.run(closed);
        one.run(laid);

        // When - its owner types it twice, then the machine is started again
        const [exit, said] = one.types('Mine-2026', 'Mine-2026');
        const next = one.run(closed);

        // Then - his in the account, the session and the keychain, and no more kept by Spwn
        expect([
            [exit, said],
            next,
            one.read('password'),
            kept(one),
            one.read('keychain').includes(`-o ${fresh} -p Mine-2026 `),
            one.has('db/secret'),
        ]).toStrictEqual([
            [0, 'The password of admin is yours now.'],
            [0, ''],
            'Mine-2026',
            // value: that password, masked.
            '30e03c46ff8eedd895b91f7d',
            true,
            [false],
        ]);
    });

    test.each([
        ['typed otherwise the second time', ['Mine-2026', 'Mine-2027'], 'The two differ.'],
        ['the public one', ['admin', 'admin'], 'That is the public one.'],
        ['of a character macOS would cut', ['two words', 'two words'], 'Use letters, digits'],
    ])('a password of its own %s changes nothing', (_what, typed, why) => {
        // Given - a guest Spwn closed
        const one = guest('admin');
        one.run(closed);
        one.run(laid);

        // When - it is typed
        const [exit, said] = one.types(...typed);

        // Then - said, and everything as it was
        expect([exit, said.startsWith(why), one.read('password'), kept(one)]).toStrictEqual([
            1,
            true,
            fresh,
            masked,
        ]);
    });

    test('a disk with no room begins no closing, loses nothing it held, and is closed once it has some', () => {
        // Given - a guest never closed, whose disk is full, and one closed whose disk filled since
        const [open, done] = [guest('admin'), guest('admin')];
        done.run(closed);
        for (const one of [open, done]) {
            writeFileSync(one.at('full'), '');
        }

        // When - each is closed, then the first again with some room
        const ran = [open.run(closed)[0], done.run(closed)[0]];
        const left = [
            open.read('password'),
            kept(open),
            ...open.has('db/secret', 'db/secret.spwn'),
        ];
        rmSync(open.at('full'));
        const again = open.run(closed)[0];

        // Then - the first refused with its account as it was, the second still read closed, then the first closed
        expect([ran, left, again, open.read('password')]).toStrictEqual([
            [1, 0],
            ['admin', stock, false, false],
            0,
            fresh,
        ]);
    });

    test('a guest closed before is written nothing more by a start', () => {
        // Given - a guest barred, laid and closed, whose files and folder then take no write
        const one = guest('admin');
        for (const step of [barred, laid, closed]) {
            one.run(step);
        }
        const files = ['sshd_config.d/000-spwn.conf', 'db/password', 'kcpassword'].map(one.at);
        const before = files.map((file) => statSync(file).ino);
        for (const file of files) {
            chmodSync(file, 0o444);
        }
        chmodSync(one.at('sshd_config.d'), 0o555);
        chmodSync(one.at('.'), 0o555);

        // When - each step runs again
        const ran = [barred, laid, closed].map((step) => one.run(step)[0]);
        chmodSync(one.at('.'), 0o755);
        chmodSync(one.at('sshd_config.d'), 0o755);

        // Then - each answered, over the same files
        expect([ran, files.map((file) => statSync(file).ino)]).toStrictEqual([[0, 0, 0], before]);
    });

    test('its sshd takes no password once barred, whatever its own files say, and is read back so', () => {
        // Given - a guest whose sshd takes passwords
        const one = guest('admin');

        // When - it is read, barred, and read again
        const ran = [heard, barred, heard].map((step) => one.run(step)[0]);

        // Then - open, then closed
        expect([ran, one.read('sshd_config.d/000-spwn.conf')]).toStrictEqual([
            [3, 0, 0],
            'PasswordAuthentication no\nKbdInteractiveAuthentication no\n',
        ]);
    });
});
