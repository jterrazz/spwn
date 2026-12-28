import { settled } from '@spwn/test/double';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../../../extension/strict.ts';
import {
    greeting,
    machineOf,
    projectOf,
    tools,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { plan } from '../../../contract/documents.ts';

// value: one mebibyte, the most bytes of a Machinefile that is read.
const mebibyte = 1_048_576;

describe('parsing', () => {
    afterEach(settled);

    test('a file past one mebibyte, a link, and a name that leaves the project are refused unread, whoever names them', async () => {
        // Given - a project with a file one byte past the bound, a link to a file of its own, and files that extend out
        const project = await projectOf({
            'big.yaml': `greeting: hello\n#${'x'.repeat(mebibyte)}\n`,
            'kept.yaml': 'greeting: hello\n',
            'climbs.yaml': 'extends: ../Machinefile\n',
            'rooted.yaml': 'extends: /etc/passwd\n',
            'nul.yaml': 'extends: "kept\\0.yaml"\n',
        });
        symlinkSync(join(project.root, 'kept.yaml'), join(project.root, 'link.yaml'));
        const dev = machineOf('dev', compose(project.files, [greeting], undefined));

        // When - each is planned
        const refused = [];
        for (const file of [
            'big.yaml',
            'link.yaml',
            '/etc/passwd',
            'climbs.yaml',
            'rooted.yaml',
            'nul.yaml',
            'a\0b',
        ]) {
            const [exit, , said] = await dev.command('machinefile', 'plan', '--on', 'dev', file);
            const codes = said.split(':', 2).join(':');
            refused.push([exit, `${codes}:`]);
        }

        // Then - each is refused as a file the project's folder does not give, and nothing ran
        expect(refused).toStrictEqual([
            [2, 'machinefile.unreadable: system.too-large:'],
            [2, 'machinefile.unreadable: system.link:'],
            [2, 'machinefile.unreadable: system.outside:'],
            [2, 'machinefile.unreadable: system.outside:'],
            [2, 'machinefile.unreadable: system.outside:'],
            [2, 'machinefile.unreadable: system.outside:'],
            [2, 'machinefile.unreadable: system.outside:'],
        ]);
        expect(dev.ran).toStrictEqual([]);
    });

    test('a key nothing owns refuses the whole file by its name, before any owner is asked', async () => {
        // Given - a file whose keys are owned but one, written last
        const project = await projectOf({
            Machinefile: 'greeting: hello\nwords: [hi]\nzebra: 1\n',
        });
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined));

        // When - it is planned
        const told = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');

        // Then - it is refused by that key alone
        expect(told).toStrictEqual([2, '', 'machinefile.unknown-key: zebra']);
    });

    test.each([
        ['an anchor and an alias', 'tools: &all [git]\nwords: *all\n', 'an anchor'],
        ['a merge key', 'tools:\n  <<: {a: b}\n', 'a merge key'],
        ['a tag', 'greeting: !!str 12\n', 'tagged'],
        ['a key written twice', 'greeting: hello\ngreeting: there\n', 'written twice'],
        ['two documents', 'greeting: hello\n---\ngreeting: there\n', 'second document'],
        ['a list', '- greeting\n', 'no document of keys'],
        ['a text', 'greeting\n', 'no document of keys'],
        ['a NUL', 'greeting: "he\0llo"\n', 'control characters are not allowed'],
        ['a key that is null', 'null: 1\ngreeting: hello\n', 'a key that is nothing'],
        ['a key that is a tilde', '~: 1\ngreeting: hello\n', 'a key that is nothing'],
        [
            'a nesting past 256 levels',
            `tools: ${'['.repeat(300)}${']'.repeat(300)}\n`,
            'exceeded max depth',
        ],
    ])(
        'a file that holds %s is refused whole as no file of keys, and nothing is planned',
        async (_trick, content, says) => {
            // Given - a file written with the trick
            const project = await projectOf({ 'trick.yaml': content });
            const dev = machineOf(
                'dev',
                compose(project.files, [greeting, tools, words], undefined),
            );

            // When - it is planned
            const [exit, answered, refused] = await dev.command(
                'machinefile',
                'plan',
                '--on',
                'dev',
                'trick.yaml',
            );

            // Then - it is refused as a bad file, saying why, and nothing ran
            expect([
                exit,
                answered,
                refused.startsWith('machinefile.bad-file: trick.yaml: '),
                refused.includes(says),
                dev.ran,
            ]).toStrictEqual([2, '', true, true, []]);
        },
    );

    test('an empty file and a file of comments plan nothing', async () => {
        // Given - an empty file and a file of comments alone
        const project = await projectOf({ 'empty.yaml': '', 'said.yaml': '# nothing yet\n' });
        const dev = machineOf('dev', compose(project.files, [greeting], undefined));

        // When - each is planned
        const [empty, said] = [
            await dev.command('machinefile', 'plan', '--on', 'dev', 'empty.yaml'),
            await dev.command('machinefile', 'plan', '--on', 'dev', 'said.yaml'),
        ];

        // Then - each plans no step
        expect([
            empty[0],
            strict(empty[1], plan).steps,
            said[0],
            strict(said[1], plan).steps,
        ]).toStrictEqual([0, [], 0, []]);
    });
});
