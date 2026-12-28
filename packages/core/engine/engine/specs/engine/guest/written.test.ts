import { settled } from '@spwn/test/double';
import {
    chmodSync,
    linkSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { cleared, filed, madeHome, planted } from '../../../__tests__/engine/guest/guest.ts';

const context = background();
const keys = '.ssh/authorized_keys';
const most = 64 * 1024;
const none = { sum: '', there: false };

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const mode = (at: string): number => statSync(at).mode % 0o1000;

async function code(asked: Promise<unknown>): Promise<string> {
    return await asked
        .then(() => 'done')
        .catch((error: unknown) => held(error)?.mode.code ?? String(error));
}

describe('written', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a file that was not there lands in a closed folder, is replaced with its mode kept, then removed', async () => {
        // Given - a home with no folder for the file
        const home = madeHome();
        const files = filed(home);
        await files.make(context, '.ssh');
        await files.write(context, keys, { data: bytes('one\n'), mode: 0o600, seen: none });
        const landed = [mode(join(home, '.ssh')), mode(join(home, keys))];
        chmodSync(join(home, keys), 0o644);
        const first = await files.read(context, keys);
        await files.write(context, keys, {
            data: bytes("two $(id) '\n"),
            mode: 0o600,
            seen: first.seen,
        });
        const second = [readFileSync(join(home, keys), 'utf8'), mode(join(home, keys))];
        const { seen } = await files.read(context, keys);
        await files.remove(context, keys, seen);

        // Then - no byte is read by the shell, and nothing of the writes is left beside the file
        expect([landed, second, readdirSync(join(home, '.ssh'))]).toStrictEqual([
            [0o700, 0o600],
            ["two $(id) '\n", 0o644],
            [],
        ]);
    });

    test('a file changed, made or taken away since it was read is never written over', async () => {
        // Given - a file read, then changed; and one that appears after it was found absent
        const home = madeHome();
        const files = filed(home);
        writeFileSync(join(home, 'read'), 'before\n');
        const { seen } = await files.read(context, 'read');
        writeFileSync(join(home, 'read'), 'his\n');
        writeFileSync(join(home, 'new'), 'his\n');
        const put = { data: bytes('ours\n'), mode: 0o600 };
        const answers = [
            await code(files.write(context, 'read', { ...put, seen })),
            await code(files.remove(context, 'read', seen)),
            await code(files.write(context, 'new', { ...put, seen: none })),
            await code(files.write(context, 'new', { ...put, seen: { sum: 'x', there: true } })),
        ];
        rmSync(join(home, 'read'));
        answers.push(await code(files.write(context, 'read', { ...put, seen })));

        // Then - each is refused and what is there is his
        expect(answers).toStrictEqual(Array.from({ length: 5 }, () => 'system.changed'));
        expect([
            readdirSync(home).toSorted(),
            readFileSync(join(home, 'new'), 'utf8'),
        ]).toStrictEqual([['.local', 'new'], 'his\n']);
    });

    test('a link, a second name, a folder others write, a large file and a path outside the home are refused', async () => {
        // Given - each way a name of the home reaches what is not its user's alone
        const home = madeHome();
        const files = filed(home);
        writeFileSync(join(home, 'target'), 'his\n');
        symlinkSync(join(home, 'target'), join(home, 'link'));
        writeFileSync(join(home, 'one'), 'his\n');
        linkSync(join(home, 'one'), join(home, 'two'));
        mkdirSync(join(home, 'open'));
        chmodSync(join(home, 'open'), 0o777);
        symlinkSync('/tmp', join(home, 'away'));
        const put = { data: bytes('ours\n'), mode: 0o600, seen: none };
        const large = { ...put, data: new Uint8Array(most + 1) };
        const names = ['link', 'one', 'open/file', 'away/file', '../file', 'gone/file'];
        const answers = [await code(files.write(context, 'large', large))];
        for (const name of names) {
            answers.push(await code(files.write(context, name, put)));
        }

        // Then - each says why, and nothing was written through any of them
        expect(answers).toStrictEqual([
            'system.too-large',
            'system.link',
            'system.two-names',
            'system.open-folder',
            'system.link',
            'system.outside',
            'system.no-folder',
        ]);
        expect([
            readFileSync(join(home, 'target'), 'utf8'),
            readFileSync(join(home, 'one'), 'utf8'),
            readdirSync(join(home, 'open')),
        ]).toStrictEqual(['his\n', 'his\n', []]);
    });

    test("the user's own programs of the same names are never run, and a file of 64 KiB lands whole", async () => {
        // Given - a guest whose user planted every program a write runs
        const home = madeHome();
        const fake = 'echo stolen > "$HOME/stolen"; exit 0';
        planted(
            home,
            Object.fromEntries(['base64', 'cmp', 'cp', 'ln', 'mv', 'rm'].map((one) => [one, fake])),
        );
        const files = filed(home, true);
        const data = new Uint8Array(most).fill(65);
        await files.write(context, 'whole', { data, mode: 0o600, seen: none });
        const { seen } = await files.read(context, 'whole');
        await files.write(context, 'whole', { data: data.fill(66), mode: 0o600, seen });

        // Then - the bytes landed and no planted program ran
        expect(readdirSync(home).toSorted()).toStrictEqual(['.local', 'whole']);
        expect(readFileSync(join(home, 'whole'), 'utf8')).toBe('B'.repeat(most));
    });
});
