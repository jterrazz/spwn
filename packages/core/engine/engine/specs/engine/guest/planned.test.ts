import { settled } from '@spwn/test/double';
import { chmodSync, existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import {
    cleared,
    filed,
    laid,
    madeHome,
    shell,
    textOf,
} from '../../../__tests__/engine/guest/guest.ts';
import { guestFiles, settable } from '../../../internal/application/written.ts';

const context = background();
const keys = '.ssh/authorized_keys';
const none = { sum: '', there: false };
const put = { data: new TextEncoder().encode('ours\n'), mode: 0o600 };

// value: what an act was refused with: its code, and where it says it stopped.
async function refusal(asked: Promise<unknown>): Promise<readonly string[]> {
    return await asked
        .then(() => ['done'])
        .catch((error: unknown) => {
            const refused = held(error);
            return refused === undefined
                ? [String(error)]
                : [refused.mode.code, refused.subject, refused.said()];
        });
}

describe('planned', () => {
    afterEach(settled);

    afterAll(cleared);

    test.each([
        ['others write', 0o702, 0o600, ['system.open-folder', 'dev: .ssh', '']],
        ['its group writes', 0o720, 0o600, ['system.open-folder', 'dev: .ssh', '']],
        [
            'its user may not write',
            0o500,
            0o600,
            ['system.failed', 'dev: .ssh', 'its user may not write in it'],
        ],
        [
            'holds a file its user may not read',
            0o700,
            0o000,
            ['system.failed', `dev: ${keys}`, 'its user may not read it'],
        ],
    ])('a read says what a write would refuse: a folder that %s', async (_, folder, file, want) => {
        // Given - the folder and the file in those modes
        const home = madeHome();
        laid(home, { [keys]: 'his\n' });
        chmodSync(join(home, keys), file);
        chmodSync(join(home, '.ssh'), folder);
        const refused = await refusal(filed(home).read(context, keys));
        chmodSync(join(home, '.ssh'), 0o700);

        // Then - it is said with the very place to mend
        expect(refused).toStrictEqual(want);
    });

    test('a folder that is gone while the copy of a repair stands is never made anew', async () => {
        // Given - a home whose folder of keys is only in the copy a cut repair left
        const home = madeHome();
        laid(home, { '.ssh.spwn-copy/authorized_keys': 'his\n' });
        const files = filed(home);
        const refused = [
            await refusal(files.read(context, keys)),
            await refusal(files.make(context, '.ssh')),
        ];

        // Then - reading and making it say so, and nothing is made
        const why = ['system.failed', 'dev: .ssh'];
        expect(refused.map((one) => one.slice(0, 2))).toStrictEqual([why, why]);
        expect(refused[0]?.[2]).toContain('the copy a repair made of it');
        expect(existsSync(join(home, '.ssh'))).toBe(false);
    });

    test('a folder reached by a link is said as the folder, and a home of another account gets nothing', async () => {
        // Given - a linked folder, and a home that is root's
        const home = madeHome();
        mkdirSync(join(home, 'dot'));
        symlinkSync('dot', join(home, '.ssh'));
        const linked = await refusal(filed(home).read(context, keys));
        const theirs = [
            await refusal(filed('/usr').read(context, 'spwn-none')),
            await refusal(filed('/usr').make(context, 'spwn-none')),
        ];

        // Then - neither is written
        expect(linked).toStrictEqual(['system.link', 'dev: .ssh', '']);
        expect(theirs).toStrictEqual([
            ['system.not-owner', 'dev: .', ''],
            ['system.not-owner', 'dev: .', ''],
        ]);
        expect(existsSync('/usr/spwn-none')).toBe(false);
    });

    test('the copies cut writes left are taken away by the next one, and no file of another name', async () => {
        // Given - two copies left by a cut, and files whose names are only near
        const home = madeHome();
        laid(home, {
            '.ssh/.authorized_keys.spwn.12': 'cut\n',
            '.ssh/.authorized_keys.spwn.99999': 'cut\n',
            '.ssh/.authorized_keys.spwn.his': 'his\n',
            '.ssh/.config.spwn.12': 'his\n',
        });
        chmodSync(join(home, '.ssh'), 0o700);
        const ran: string[][] = [];
        await guestFiles('dev', shell(home, ran)).write(context, keys, { ...put, seen: none });

        // Then - his stay, and the bytes were on the disk before they had the name
        expect(readdirSync(join(home, '.ssh')).toSorted()).toStrictEqual([
            '.authorized_keys.spwn.his',
            '.config.spwn.12',
            'authorized_keys',
        ]);
        const script = ran[0]?.[2] ?? '';
        const [synced, named] = ['/bin/sync "$n"', '/bin/mv -f'].map((one) => script.indexOf(one));
        expect([synced !== -1, (synced ?? 0) < (named ?? 0)]).toStrictEqual([true, true]);
    });

    // invariant: any program of the guest reads the words of a command, and its agent keeps them.
    test('no word of a write or of a removal holds a byte of the file, and an act whose input is cut writes nothing', async () => {
        // Given - a file of the user's, and a guest that writes down the words it is asked
        const home = madeHome();
        laid(home, { [keys]: 'his-own-line\n' });
        chmodSync(join(home, '.ssh'), 0o700);
        const ran: string[][] = [];
        const files = guestFiles('dev', shell(home, ran));
        const text = ['our', 'own', 'line'].join('-');
        const data = new TextEncoder().encode(text);

        // When - an input is cut before its end, then the file is written, read and removed
        const { seen } = await files.read(context, keys);
        const cutting = guestFiles('dev', async (on, command, input) => {
            const half = input?.reveal()?.slice(0, -2);
            return await shell(home, ran)(on, command, half && hold('', half));
        });
        const { seen: again } = await cutting.read(context, keys);
        const cut = await refusal(cutting.write(context, keys, { data, mode: 0o600, seen: again }));
        const kept = textOf(home, keys);
        await files.write(context, keys, { data, mode: 0o600, seen });
        const written = textOf(home, keys);
        const last = await files.read(context, keys);
        await files.remove(context, keys, last.seen);

        // Then - each did its work, and the words hold neither text, as it is nor in base64
        const words = ran.flat().join('\n');
        const texts = ['his-own-line\n', text].flatMap((one) => [one.trim(), btoa(one)]);
        expect([cut[0], kept, written]).toStrictEqual(['system.failed', 'his-own-line\n', text]);
        expect(existsSync(join(home, keys))).toBe(false);
        expect(texts.filter((one) => words.includes(one))).toStrictEqual([]);
    });

    test.each(['his\n', undefined])(
        'a disk that takes no byte is said, the file (%j) as it was and no copy left',
        async (before) => {
            // Given - a guest whose shell may write nothing in any file
            const home = madeHome();
            laid(home, {
                '.ssh/config': 'his\n',
                ...(before === undefined ? {} : { [keys]: before }),
            });
            chmodSync(join(home, '.ssh'), 0o700);
            const run = shell(home, []);
            const full = `trap '' XFSZ; ulimit -f 0; exec "$@"`;
            const files = guestFiles(
                'dev',
                async (on, command, input) =>
                    await run(on, ['/bin/sh', '-c', full, 'full', ...command], input),
            );
            const got = before === undefined ? undefined : await files.read(context, keys);
            const seen = got?.seen ?? none;
            const refused = await refusal(files.write(context, keys, { ...put, seen }));

            // Then - the file is whole or still not there
            expect(refused).toStrictEqual([
                'system.failed',
                `dev: ${keys}`,
                'it could not be written, its disk may be full',
            ]);
            expect(textOf(home, keys)).toBe(before);
            expect(readdirSync(join(home, '.ssh'))).toHaveLength(before === undefined ? 1 : 2);
        },
    );

    test('a setting reaches the file of public keys alone: any other runs nothing', async () => {
        // Given - the door as a setting is handed it, and a file that may hold a secret
        const home = madeHome();
        writeFileSync(join(home, '.netrc'), 'his\n');
        const ran: string[][] = [];
        const files = guestFiles('dev', shell(home, ran), settable);
        const refused = [
            await refusal(files.read(context, '.netrc')),
            await refusal(files.write(context, '.netrc', { ...put, seen: none })),
            await refusal(files.make(context, '.config')),
            await refusal(files.write(context, '.ssh', { ...put, seen: none })),
            await refusal(files.read(context, '.ssh')),
        ];

        // Then - no byte of it became a word of a command
        const only = 'only .ssh/authorized_keys';
        expect(refused).toStrictEqual([
            [`Error: a setting writes no .netrc in a machine, ${only}`],
            [`Error: a setting writes no .netrc in a machine, ${only}`],
            [`Error: a setting writes no .config in a machine, ${only}`],
            [`Error: a setting writes no .ssh in a machine, ${only}`],
            [`Error: a setting writes no .ssh in a machine, ${only}`],
        ]);
        expect(ran).toStrictEqual([]);
        await files.make(context, '.ssh');
        expect(existsSync(join(home, '.ssh'))).toBe(true);
    });
});
