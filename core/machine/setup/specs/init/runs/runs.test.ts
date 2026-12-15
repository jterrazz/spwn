import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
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

// value: the fleet of the proofs, which holds one machine, `dev`.
async function taken(_context: unknown, name: string): Promise<boolean> {
    return await Promise.resolve(name === 'dev');
}

function folder(): string {
    const made = mkdtempSync(join(tmpdir(), 'setup-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    return made;
}

type Run = (...args: readonly string[]) => Promise<readonly unknown[]>;

function runOf(shelf: Shelf, home: string, data: string): Run {
    const calls = compose({ data, home, judge, open: filesAt, shelf, taken });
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

    // invariant: a name a machine of the fleet holds is refused, since show and logs by it would answer This Mac and
    // hide that machine (E2E-FIX-A #4).
    test('a name a machine of the fleet holds is refused setup.name-taken, before anything is written', async () => {
        // Given - a fresh home, an empty memory, and a fleet that holds dev
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - this Mac is named dev, then the plan of it is asked
        const answer = await run('init', '--name', 'dev');
        const planned = await run('init', '--name', 'dev', '--plan');

        // Then - both refused, nothing kept, and the home holds what it held
        expect([answer, planned, await rows(shelf), listed(home)]).toStrictEqual([
            [2, '', 'setup.name-taken: dev'],
            [2, '', 'setup.name-taken: dev'],
            [],
            ['. folder'],
        ]);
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

    test('there is no marker to make: a run writes nothing of the owner, and `setup own` is no command (DECISIONS 2026-12-15, "no marker")', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - it is named, then `setup own` is asked
        const named = await run('init', '--name', 'macbook');
        const [exit, answered, refused] = await run('setup', 'own', '--yes');

        // Then - nothing but the data folder is made, and `setup own` is unknown
        expect([
            named[0],
            existsSync(join(home, '.config')),
            exit,
            answered,
            String(refused).startsWith('command.unknown') || String(refused).includes('unknown'),
        ]).toStrictEqual([0, false, 2, '', true]);
    });

    test('the plan of a first run with no name, on a Mac that has none yet, says what it would do and keeps nothing (E2E-FIX-A #17)', async () => {
        // Given - a fresh home and an empty memory
        const shelf = inProcess();
        const [home, run] = program(shelf);

        // When - the plan is asked with no name
        const [exit, answered] = await run('init', '--plan');
        const said = String(answered);

        // Then - it answers, saying the name is the one given with --name, and nothing is kept or made
        expect([
            exit,
            said.includes('keep the name given with --name in the memory of the engine'),
            said.includes('"~/.local/share/spwn-next/vms"'),
            await rows(shelf),
            listed(home),
        ]).toStrictEqual([0, true, true, [], ['. folder']]);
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
