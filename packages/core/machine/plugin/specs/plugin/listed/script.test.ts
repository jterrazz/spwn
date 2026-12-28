import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal } from '../../../__tests__/plugin/bench.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { carries, shown } from '../../../contract/documents.ts';

const long = '@fleet/long';
const manifest = `kind: plugin
summary: 'A script of three lines.'
app:
    install:
        script:
            - run: |
                  set -eu
                  first-act
                  second-act
              installed-if: { path: ~/.long }
`;

// value: an invented token, and a plugin that hands it on the one line of its script, and of the one that removes it.
const token = `tk-${'4f9Zq7'.repeat(6)}`;
const sends = '@spwn/tool';
const oneLine = `kind: plugin
summary: 'A script of one line.'
app:
    install:
        script:
            - run: 'send-it --header "Authorization: Bearer ${token}"'
              removed-by: scripts/remove.sh
              installed-if: { path: ~/.sends }
`;

describe('script', () => {
    afterEach(settled);

    test('a script Spwn ran is listed by its number of lines, and its record keeps it whole', async () => {
        // Given - a plugin installed by a script of three lines
        const dev = inWorld('linux', { beside: new Map([[long, manifest]]), store: false });
        const [exit, , refusal] = await dev.command(...installing(long));
        expect([exit, refusal]).toStrictEqual([0, '']);

        // When - the plugins of the machine are listed, and that one shown
        const [, list] = await dev.command('plugins', 'list', '--on', 'dev');
        const [, one] = await dev.command('plugins', 'show', '--on', 'dev', long);

        // Then - neither prints the script, and the record still holds it
        expect(strict(list, carries).plugins.map((each) => each.names)).toStrictEqual([
            ['a script of 3 lines'],
        ]);
        expect(strict(one, shown).names).toStrictEqual(['a script of 3 lines']);
        expect(list + one).not.toContain('second-act');
        const record = await recordOf(dev.shelf, background(), long);
        expect(record?.names.join('')).toContain('second-act');
    });

    test('a script of one line is said by its number of lines too, and no answer holds the token in it', async () => {
        // Given - a plugin whose script and whose removal hand a token
        const dev = inWorld('linux', {
            beside: new Map([[sends, oneLine]]),
            files: new Map([['scripts/remove.sh', `take-back "Authorization: Bearer ${token}"\n`]]),
            store: false,
        });

        // When - it is planned, refused with no word, installed, listed, shown, and its removal refused then done
        const planned = await planOf(dev, sends);
        const unasked = await dev.command('plugins', 'install', '--on', 'dev', sends);
        const installed = await dev.command(...installing(sends));
        const listed = await dev.command('plugins', 'list', '--on', 'dev');
        const page = await dev.command('plugins', 'show', '--on', 'dev', sends);
        const kept = await dev.command('plugins', 'remove', '--on', 'dev', sends);
        const removed = await dev.command(...removal(sends));

        // Then - the names are the number of lines, the plan shows the script with its token withheld, and none holds it
        expect(strict(listed[1], carries).plugins.map((each) => each.names)).toStrictEqual([
            ['a script of 1 line'],
        ]);
        expect(strict(page[1], shown).names).toStrictEqual(['a script of 1 line']);
        expect(planned[1]).toContain('send-it --header');
        expect(removed[1]).toContain('take-back');
        const answers = [planned, unasked, installed, listed, page, kept, removed];
        expect(answers.flat().join('\n')).not.toContain(token);
    });

    test('a record an older engine wrote, whose script is among what it added, says it by its lines too', async () => {
        // Given - a script installed, its record as an older engine wrote it
        const dev = inWorld('linux', {
            beside: new Map([[sends, oneLine]]),
            files: new Map([['scripts/remove.sh', 'take-back']]),
            store: false,
        });
        await dev.command(...installing(sends));
        const [[key, row] = ['', '']] = [...(await dev.shelf.rows(background()))];
        const record = await recordOf(dev.shelf, background(), sends);
        dev.shelf.lay(
            key,
            row.replace('"added":[]', () => `"added":${JSON.stringify(record?.names)}`),
        );

        // When - it is listed and shown
        const [, listed] = await dev.command('plugins', 'list', '--on', 'dev');
        const [, page] = await dev.command('plugins', 'show', '--on', 'dev', sends);

        // Then - what it added is its number of lines, and the token is in neither
        expect(strict(listed, carries).plugins.map((each) => each.added)).toStrictEqual([
            ['a script of 1 line'],
        ]);
        expect(strict(page, shown).added).toStrictEqual(['a script of 1 line']);
        expect(`${listed}${page}`).not.toContain(token);
    });

    test('a record an older engine wrote, whose address is among what it added, says it without its token', async () => {
        // Given - a script at an address installed, its record holding the address whole among what it added
        const address = 'https://get.example/install.sh';
        const from = oneLine
            .replace(/run: '.*'/u, () => `url: '${address}'\n              shell: sh`)
            .replace(/ +removed-by: .*\n/u, '');
        const dev = inWorld('linux', { beside: new Map([[sends, from]]), store: false });
        const [exit, , refusal] = await dev.command(...installing(sends));
        expect([exit, refusal]).toStrictEqual([0, '']);
        const [[key, row] = ['', '']] = [...(await dev.shelf.rows(background()))];
        const added = `"added":["${address}?k=${token}"]`;
        dev.shelf.lay(
            key,
            row.replace('"added":[]', () => added),
        );
        const older = await dev.shelf.rows(background());
        expect([...older.values()].join('')).toContain(token);

        // When - it is listed and shown
        const [, listed] = await dev.command('plugins', 'list', '--on', 'dev');
        const [, page] = await dev.command('plugins', 'show', '--on', 'dev', sends);

        // Then - the address is said, and what it hides withheld
        expect(strict(listed, carries).plugins.map((each) => each.added)).toStrictEqual([
            [`${address}?withheld`],
        ]);
        expect(strict(page, shown).added).toStrictEqual([`${address}?withheld`]);
        expect(`${listed}${page}`).not.toContain(token);
    });

    test('a removal that cannot undo a script of one line says how long it was, never its words', async () => {
        // Given - a script that nothing takes back installed, and no sign of it in its record or its plugin
        const from = oneLine.replace(/ +removed-by: .*\n/u, '');
        const beside = new Map([[sends, from]]);
        const dev = inWorld('linux', { beside, store: false });
        await dev.command(...installing(sends));
        const [[key, row] = ['', '']] = [...(await dev.shelf.rows(background()))];
        dev.shelf.lay(key, row.replace(/,"sign":"[^"]*"/u, ''));
        beside.set(sends, from.replace(/ +installed-if: .*\n/u, ''));

        // When - it is removed
        const removed = await dev.command(...removal(sends));

        // Then - what is left is said by its lines, and the token nowhere
        expect(removed.join('\n')).toContain('It ran a script of 1 line.');
        expect(removed.join('\n')).not.toContain(token);
    });

    test('a plan whose script changed by its token alone is another plan', async () => {
        // Given - one plugin, and the same with another token
        const other = oneLine.replace(token, `tk-${'7qZ9f4'.repeat(6)}`);

        // When - each is planned
        const digests = await Promise.all(
            [oneLine, other].map(async (text) => {
                const dev = inWorld('linux', {
                    beside: new Map([[sends, text]]),
                    files: new Map([['scripts/remove.sh', 'take-back']]),
                    store: false,
                });
                const [, plan] = await planOf(dev, sends);
                return /"digest":"(?<digest>\w+)"/u.exec(plan)?.groups?.digest;
            }),
        );

        // Then - what is shown reads the same but for its sum, and a word given for one is not a word for the other
        expect(digests[0]).toMatch(/^\w+$/u);
        expect(digests[0]).not.toBe(digests[1]);
    });
});
