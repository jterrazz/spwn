import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import { compose, here, store } from '../../../composition.ts';

function folder(): string {
    const made = mkdtempSync(join(tmpdir(), 'setup-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    return made;
}

type Run = (...args: readonly string[]) => Promise<readonly unknown[]>;

function runOf(shelf: Shelf, home: string, data: string): Run {
    const calls = compose({ data, home, open: filesAt, shelf });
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

    test.each([
        [['init'], 'setup.unnamed'],
        [['init', '--name', 'Mac Book'], 'setup.bad-name: Mac Book'],
        [['init', '--name', '../vms'], 'setup.bad-name: ../vms'],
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
