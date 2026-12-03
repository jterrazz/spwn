import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';

import type { Row } from '../../../kernel/record/record.ts';
import { fleet, released } from '../__setup__/machines.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the id a need this Mac read has, drawn as the needs draw it: from the Mac, the machine, the check and what it
// says.
function needID(machine: string, check: string, says: string): string {
    const drawn = ['This Mac', machine, check, says].join('\u0000');
    return createHash('sha256').update(drawn).digest('hex').slice(0, 8);
}

const install = `"plugin":"git","way":"apt","names":["git"],"added":["git"],"source":"sha256:${'0'.repeat(64)}"`;

// value: the rows every store the program carries holds of dev and of lab, before the rename.
const planted = [
    ['plugins.installs', 'git on dev', `{"kind":"install","machine":"dev",${install}}`],
    ['plugins.installs', 'git on lab', `{"kind":"install","machine":"lab",${install}}`],
    ['extensions.switches', 'dev/example', '{"kind":"switch","on":false}'],
    ['extensions.switches', 'lab/example', '{"kind":"switch","on":false}'],
    [
        'findings.cleared',
        needID('dev', 'example.check', 'it is down'),
        '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"dev","check":"example.check"}',
    ],
    [
        'findings.cleared',
        needID('lab', 'example.check', 'it is down'),
        '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"lab","check":"example.check"}',
    ],
    [
        'vault.book',
        'book',
        '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev","lab"]}]}',
    ],
    ['example.greetings', 'dev', '{"kind":"history","documents":["hello"]}'],
    ['example.greetings', 'lab', '{"kind":"history","documents":["hello"]}'],
].map(([store, key, document]) => ({
    document: encoder.encode(document),
    key: key ?? '',
    store: store ?? '',
}));

function names(row: Row, document: string, name: string): boolean {
    return (
        row.key === name ||
        row.key.endsWith(` on ${name}`) ||
        row.key.startsWith(`${name}/`) ||
        document.includes(`"${name}"`)
    );
}

// value: every row that still names dev, or keeps the clear of box under another id than its need's, and how many
// rows name box and lab.
function read(
    rows: readonly Row[],
): readonly [readonly string[], Readonly<Record<string, number>>] {
    const stale: string[] = [];
    const named = { box: 0, lab: 0 };
    const cleared = needID('box', 'example.check', 'it is down');
    for (const row of rows) {
        const document = decoder.decode(row.document);
        if (row.key.includes('dev') || document.includes('"dev"')) {
            stale.push(`${row.store}/${row.key}`);
        }
        named.box += names(row, document, 'box') ? 1 : 0;
        named.lab += names(row, document, 'lab') ? 1 : 0;
        if (row.store === 'findings.cleared' && document.includes('"box"') && row.key !== cleared) {
            stale.push(`the clear of box under ${row.key}`);
        }
    }
    return [stale, named];
}

afterEach(settled);

describe('rename', () => {
    afterEach(released);

    test('testARenameLeavesNoRowOfTheOldName: a machine renamed leaves no row that names it by its old name, through every store the program carries, and the rows of another machine stay', async () => {
        // Given - the core over dev and lab, both stopped, every store holding a row of each
        const on = await fleet(
            [
                { name: 'dev', running: false },
                { name: 'lab', running: false },
            ],
            { extensions: [example()], planted },
        );

        // When - dev is renamed box
        const [exit, , refused] = await on.run('machines', 'edit', 'dev', '--name', 'box');

        // Then - no row names dev, six name box and six lab, and the clear of box is kept under the id its need has
        const [stale, named] = read(await on.rows());
        expect([exit, refused, stale, named, on.unanswered]).toStrictEqual([
            0,
            '',
            [],
            { box: 6, lab: 6 },
            [],
        ]);
    });
});
