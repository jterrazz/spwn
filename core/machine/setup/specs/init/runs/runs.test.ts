import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import { compose, here, store } from '../../../composition.ts';
import type { Judged } from '../../../composition.ts';

// value: the judge the core hands, as a proof stands for it: the name with its outer spaces dropped, This Mac's own word
// value: and a name of nothing but spaces refused; the rule itself is the machine brick's, proved there.
function judge(raw: string): Judged {
    const name = raw.trim();
    if (name === '') {
        return { refused: 'form' };
    }
    return name === 'This Mac' ? { refused: 'this-mac' } : { name };
}

function folder(): string {
    const made = mkdtempSync(join(tmpdir(), 'setup-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    return made;
}

type Run = (...args: readonly string[]) => Promise<readonly unknown[]>;

// value: the marker of the account whose engine runs machines of its own, below the home, as the machine brick reads it.
const marker = '.config/spwn-next/own-machines';

function runOf(shelf: Shelf, home: string, data: string): Run {
    const calls = compose({ data, home, judge, marker, open: filesAt, shelf });
    return async (...args) => {
        const [exit, answered, refused] = await new Program({
            calls,
            excepted: { init: 'setup.init' },
            name: 'spwn',
        }).told(background(), args);
        return [exit, answered.trim(), refused];
    };
}

// value: the program of the proofs, over a fresh home whose data is the program's folder below it.
function program(shelf: Shelf): readonly [string, Run] {
    const home = folder();
    return [home, runOf(shelf, home, join(home, '.local', 'share', 'spwn-next'))];
}

// value: every row the shelf holds, as `<store> <key> <document>`.
async function rows(shelf: Shelf): Promise<readonly string[]> {
    const all = await shelf.all(background());
    return all.map((row) => `${row.store} ${row.key} ${new TextDecoder().decode(row.document)}`);
}

// value: every path below a folder, each said a folder or a file, sorted.
function listed(root: string, below = '.'): readonly string[] {
    const at = join(root, below);
    const kind = statSync(at).isDirectory() ? 'folder' : 'file';
    const inner =
        kind === 'folder'
            ? readdirSync(at).flatMap((name) =>
                  listed(root, below === '.' ? name : `${below}/${name}`),
              )
            : [];
    return [`${below} ${kind}`, ...inner].toSorted();
}

const folders =
    '"folders":["~/.local/share/spwn-next","~/.local/share/spwn-next/vms","~/.local/share/spwn-next/sources"]';

describe('runs', () => {
    test('testInitNamesThisMacAndMakesTheFoldersOfItsData: one record and the folders of the data, the same again, a rename', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - it is named, run again with no name and the same name, then renamed
        const first = await run('init', '--name', 'macbook');
        const tree = listed(home);
        const memory = await rows(shelf);
        const kept = await here(shelf)(background());
        const again = [await run('init'), await run('init', '--name', 'macbook')];
        const treeAgain = listed(home);
        const memoryAgain = await rows(shelf);
        const renamed = await run('init', '--name', 'studio');
        const received: unknown[] = [
            first,
            tree,
            memory,
            kept,
            again,
            treeAgain,
            memoryAgain,
            renamed,
            await rows(shelf),
        ];

        // Then - one record, the folders and nothing else; nothing changed by a run again; the rename kept alone
        expect(received).toStrictEqual([
            [0, `{"name":"macbook",${folders}}`, ''],
            [
                '. folder',
                '.local folder',
                '.local/share folder',
                '.local/share/spwn-next folder',
                '.local/share/spwn-next/sources folder',
                '.local/share/spwn-next/vms folder',
            ],
            [`${store.name} this-mac {"kind":"this-mac","name":"macbook"}`],
            ['macbook', true],
            [
                [0, `{"name":"macbook",${folders}}`, ''],
                [0, `{"name":"macbook",${folders}}`, ''],
            ],
            tree,
            memory,
            [0, `{"name":"studio",${folders}}`, ''],
            ['setup.name this-mac {"kind":"this-mac","name":"studio"}'],
        ]);
    });

    test('the name of this Mac is kept as the judge the core hands tidied it, and its plan says it so (plan amendment 193 (3))', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [, run] = program(shelf);

        // When - it is planned, then named, with the owner's words, outer spaces and all
        const [, planned] = await run('init', '--name', '  Mac Mini ', '--plan');
        const answer = await run('init', '--name', '  Mac Mini ');
        const [name] = await here(shelf)(background());

        // Then - the plan, the answer and the memory say the name tidied
        expect([
            String(planned).includes('keep the name Mac Mini in the memory of the engine'),
            answer,
            name,
        ]).toStrictEqual([true, [0, `{"name":"Mac Mini",${folders}}`, ''], 'Mac Mini']);
    });

    test.each([
        [['init'], 'setup.unnamed'],
        [['init', '--name', '   '], 'setup.bad-name:    '],
        [['init', '--name', 'This Mac'], 'setup.this-mac: This Mac'],
    ])('testInitRefusesBeforeAnythingIsWritten: %j', async (args, refused) => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - a run is refused
        const answer = await run(...args);
        const received: unknown[] = [answer, await rows(shelf), listed(home)];

        // Then - nothing is kept and the home holds what it held
        expect(received).toStrictEqual([[2, '', refused], [], ['. folder']]);
    });

    test('testThePlanOfInitKeepsAndMakesNothing: the plan says the name and the folders, and keeps and makes nothing', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - the plan of a first run is asked
        const [exit, answered] = await run('init', '--name', 'macbook', '--plan');
        const said = String(answered);
        const received: unknown[] = [
            exit,
            said.includes('keep the name macbook in the memory of the engine'),
            said.includes('"~/.local/share/spwn-next/vms"'),
            await rows(shelf),
            listed(home),
        ];

        // Then - it says the name and the folders, and nothing is kept or made
        expect(received).toStrictEqual([0, true, true, [], ['. folder']]);
    });

    test('a bare init, named or not, leaves no marker of the owner own machines, and its plan names none (QA-FIX-8 ruling)', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - the plan of a first run is asked, then it is run with a name, then with none
        const [, planned] = await run('init', '--name', 'macbook', '--plan');
        const named = await run('init', '--name', 'macbook');
        const unnamed = await run('init');
        const received: unknown[] = [
            String(planned).includes('own-machines'),
            named[0],
            unnamed[0],
            existsSync(join(home, marker)),
            existsSync(join(home, '.config')),
        ];

        // Then - the plan says no marker, and neither run made it nor its folder
        expect(received).toStrictEqual([false, 0, 0, false, false]);
    });

    test('setup own asks a yes, plans and writes nothing then, makes the marker empty at 0600 with the yes, and keeps one there byte for byte (QA-FIX-8 ruling)', async () => {
        // Given - a fresh home, and a second home whose marker the owner made himself, holding words of his
        const [home, run] = program(inProcess());
        const [owned, runOwned] = program(inProcess());
        mkdirSync(join(owned, '.config', 'spwn-next'), { recursive: true });
        writeFileSync(join(owned, marker), 'mine\n', { mode: 0o644 });

        // When - it is asked with no yes, then its plan, then with the yes in each home
        const unasked = await run('setup', 'own');
        const planned = await run('setup', 'own', '--plan');
        const before = [existsSync(join(home, marker)), existsSync(join(home, '.config'))];
        const made = await run('setup', 'own', '--yes');
        const kept = await runOwned('setup', 'own', '--yes');
        const keptUnasked = await runOwned('setup', 'own');
        const received: unknown[] = [
            unasked[0],
            String(unasked[2]).startsWith('confirmation.needed: '),
            planned[0],
            String(planned[1]).includes('"~/.config/spwn-next/own-machines"'),
            before,
            made,
            readFileSync(join(home, marker), 'utf8'),
            statSync(join(home, marker)).mode % 0o1000,
            kept,
            String(keptUnasked[2]).startsWith('confirmation.needed: '),
            readFileSync(join(owned, marker), 'utf8'),
            statSync(join(owned, marker)).mode % 0o1000,
        ];

        // Then - refused for its yes and planned with nothing written; made empty at 0600; the owner's kept as it was
        expect(received).toStrictEqual([
            2,
            true,
            0,
            true,
            [false, false],
            [0, '{"marker":"~/.config/spwn-next/own-machines","made":true}', ''],
            '',
            0o600,
            [0, '{"marker":"~/.config/spwn-next/own-machines","made":false}', ''],
            true,
            'mine\n',
            0o644,
        ]);
    });

    test('setup own whose marker cannot be made, its folder a file of the owner, refuses setup.unowned and writes nothing (QA-FIX-8 ruling)', async () => {
        // Given - a home whose ~/.config is a file of the owner
        const [home, run] = program(inProcess());
        writeFileSync(join(home, '.config'), 'his\n', { mode: 0o644 });

        // When - setup own is asked with the yes
        const [exit, answered, refused] = await run('setup', 'own', '--yes');

        // Then - refused for the marker, naming it, and his file kept as it was
        expect([
            exit,
            answered,
            String(refused).startsWith('setup.unowned: ~/.config/spwn-next/own-machines: '),
            readFileSync(join(home, '.config'), 'utf8'),
        ]).toStrictEqual([1, '', true, 'his\n']);
    });

    test('testAFolderOfDataOutsideTheHomeIsRefused: a folder of data that is not below the home refuses the run', async () => {
        // Given - a home whose data is its parent, and a memory that keeps this Mac's name
        const shelf = inProcess();
        const [, named] = program(shelf);
        await named('init', '--name', 'macbook');
        const home = folder();
        const run = runOf(shelf, home, dirname(home));

        // When - it is run with another name
        const answer = await run('init', '--name', 'studio');
        const received: unknown[] = [answer, await rows(shelf)];

        // Then - it is refused, naming the home, and the name kept is the one it was
        expect(received).toStrictEqual([
            [2, '', `setup.no-home: ${home}`],
            [`${store.name} this-mac {"kind":"this-mac","name":"macbook"}`],
        ]);
    });

    test('testTheHomeItselfIsNoFolderOfData: a folder of data that is the home, written plain or with a trailing slash, refuses the run', async () => {
        // Given - a home whose data is the home itself
        const home = folder();
        const shelf = inProcess();

        // When - it is run, the data written as the home and as the home with a trailing slash
        const answers = [
            await runOf(shelf, home, home)('init', '--name', 'macbook'),
            await runOf(shelf, home, `${home}/`)('init', '--name', 'macbook'),
        ];
        const received: unknown[] = [answers, await rows(shelf), listed(home)];

        // Then - each is refused, naming the home, and nothing is kept or made
        expect(received).toStrictEqual([
            [
                [2, '', `setup.no-home: ${home}`],
                [2, '', `setup.no-home: ${home}`],
            ],
            [],
            ['. folder'],
        ]);
    });
});
