import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { store as facts } from '../../../packages/core/engine/engine/internal/application/facts.ts';
import { unnamings } from '../../../packages/core/engine/engine/internal/application/reach.ts';
import { store as switches } from '../../../packages/core/engine/engine/internal/application/rows.ts';
import { store as history } from '../../../packages/core/engine/engine/internal/infrastructure/books/histories.ts';
import { nights } from '../../../packages/core/engine/rules/contract/rules.ts';
import { isCreation } from '../../../packages/core/kernel/record/forgotten.ts';
import type { Store } from '../../../packages/core/kernel/record/record.ts';
import { store as observations } from '../../../packages/core/machine/checks/composition.ts';
import { copies } from '../../../packages/core/machine/machine/internal/infrastructure/own/copies.ts';
import { store as installs } from '../../../packages/core/machine/plugin/composition.ts';
import { store as scopeStore } from '../../../packages/core/machine/scope/composition.ts';
import { levelStore } from '../../../packages/core/machine/setting/composition.ts';

const root = join(import.meta.dir, '..', '..', '..');

// value: the folders whose code declares the stores of the program.
const members = ['packages/core', 'apps', 'packages/primitives', 'packages/extensions'];

// value: every file of code of the program, its tests, specs and fixtures left out.
function sources(folder: string): readonly string[] {
    return readdirSync(folder).flatMap((name) => {
        const path = join(folder, name);
        if (['node_modules', '__tests__', '__fixtures__', 'specs', '.artifacts'].includes(name)) {
            return [];
        }
        if (statSync(path).isDirectory()) {
            return sources(path);
        }
        return name.endsWith('.ts') && !name.endsWith('.test.ts') ? [path] : [];
    });
}

// value: the name of every store a file of the program declares through the record of the kernel, by its file.
function declared(): ReadonlyMap<string, string> {
    const found = new Map<string, string>();
    for (const path of members.flatMap((member) => sources(join(root, member)))) {
        const text = readFileSync(path, 'utf8');
        if (!text.includes('kernel/record/record')) {
            continue;
        }
        for (const match of text.matchAll(
            /declare\(\s*'(?<store>[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)'/gu,
        )) {
            found.set(match.groups?.store ?? '', relative(root, path));
        }
    }
    return found;
}

// value: the stores that keep a record about a machine, each keyed by its creation, and every history of every part, a
// store `<part>.<history>` the histories declare.
const aboutMachines: readonly Store[] = [
    installs,
    switches,
    facts,
    history('probe.history', 'a probe'),
    nights,
    levelStore,
    observations,
    copies,
    scopeStore,
];

// value: the stores whose key names no machine, each with why.
const aboutNone: Readonly<Record<string, string>> = {
    'device.addresses': 'outbound SSH targets keyed by local label',
    'device.book': 'the Macs and devices paired with this Mac',
    'engine.operations': 'the acts the engine runs, by their token',
    'findings.tried': 'the repairs tried, by the id of the need',
    'journal.lines': 'the lines of the journal, by their time',
    'journal.machines':
        'what machines asked, by its time or its day: history, which a delete keeps and no later machine reads as its own',
    'machine.images': 'the images, by their name',
    'machine.machines': 'the record of each machine itself, which its delete takes',
    'rules.switches': 'the switches by rule id',
    'rules.upkeep': 'the fleet default',
    'setup.name': "This Mac's own name",
    'sources.followed': 'the shared sources of the Library',
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// invariant: every store the program declares is judged: one about a machine is keyed by the creation of the machine
// and forgotten with it, one whose documents name a machine inside them is handed to the forgetting the engine runs,
// so a machine made again under a name inherits nothing; any other says why its key names none. A store added and
// judged by none of the three lists fails here.
describe('forgotten', () => {
    test('every store the program declares is either about a machine, keyed by its creation, naming machines inside its documents, forgotten by the engine, or about none', () => {
        // Given - every store the code declares
        const stores = declared();

        // When - each is looked for in the three lists
        const unjudged = [...stores.keys()].filter(
            (name) =>
                !aboutMachines.some((one) => one.name === name) &&
                !unnamings.some((one) => one.store === name) &&
                aboutNone[name] === undefined,
        );
        const gone = [...Object.keys(aboutNone), ...unnamings.map((one) => one.store)].filter(
            (name) => !stores.has(name),
        );

        // Then - none is left unjudged, no store judged is gone from the code, and the named ones are these two, the vault's first
        expect([unjudged, gone, unnamings.map((one) => one.store)]).toStrictEqual([
            [],
            [],
            ['vault.book', 'findings.cleared'],
        ]);
    });

    test('every store that names machines inside its documents takes the id of a machine deleted out of a document that names it', () => {
        // Given - a book granting a secret to dev and lab, and a clear of a need this Mac read on dev
        const documents: Readonly<Record<string, string>> = {
            'findings.cleared':
                '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"dev","check":"example.check"}',
            'vault.book':
                '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev","lab"]}]}',
        };

        // When - dev's id is forgotten from each
        const read = unnamings.map((one) => {
            const next = one.row('book', encoder.encode(documents[one.store] ?? ''), 'dev');
            return [one.store, next instanceof Uint8Array ? decoder.decode(next) : next];
        });

        // Then - the clear is deleted, and the book keeps lab's grant alone
        expect(read).toStrictEqual([
            [
                'vault.book',
                '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["lab"]}]}',
            ],
            ['findings.cleared', null],
        ]);
    });

    test('every store about a machine names the creation of the machine its key is about, never its name', () => {
        // Given - the keys each store about a machine writes for `dev` made at 14:51:31, and for the word `dev` alone
        const keyed: readonly (readonly [Store, string, string])[] = [
            [nights, 'dev@20261207T145131Z/security', 'dev/security'],
            [levelStore, 'timezone/dev@20261207T145131Z', 'timezone/dev'],
            [installs, '@spwn/zed on dev@20261207T145131Z', '@spwn/zed on dev'],
            [switches, 'dev@20261207T145131Z/ports', 'dev/ports'],
            [facts, 'dev@20261207T145131Z', 'dev'],
            [aboutMachines[3] ?? facts, 'dev@20261207T145131Z', 'dev'],
            [observations, 'dev@20261207T145131Z', 'dev'],
            [copies, 'dev@20261207T145131Z/0a1b2c', 'dev/0a1b2c'],
            [scopeStore, 'dev@20261207T145131Z', 'dev'],
        ];

        // When - each store says what its keys are about
        const read = keyed.map(([store, born, named]) => [
            store.about?.(born) ?? 'none',
            isCreation(store.about?.(named) ?? ''),
        ]);

        // Then - each says the creation, and a key by the name alone names no creation, so it is never forgotten as one
        expect(read).toStrictEqual(keyed.map(() => ['dev@20261207T145131Z', false]));
    });
});
