import { Database } from 'bun:sqlite';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { thisMacHere } from '../__setup__/life.ts';
import { dataOf, folderAt, openedOver, outcome, reopened, said } from './__setup__/fleet.ts';
import { realHome } from './__setup__/homed.ts';

// value: a state as it is kept beside this proof: the table and the stamp of the memory with its rows, then the files.
type State = {
    readonly home: Readonly<Record<string, string>>;
    readonly rows: readonly {
        readonly document: unknown;
        readonly key: string;
        readonly store: string;
    }[];
    readonly settings: Readonly<Record<string, string>>;
    readonly source: Readonly<Record<string, string>>;
    readonly stamp: number;
    readonly table: string;
};

function isState(read: unknown): read is State {
    const names = ['home', 'rows', 'settings', 'source', 'stamp', 'table'];
    return typeof read === 'object' && read !== null && names.every((name) => name in read);
}

// invariant: v0.1.0 left it yesterday, whatever the day: the engine lets go of an operation after 7 days and of a line of
// the journal after 30, so a date written in the fixture would make this proof fail once it is that old.
function stateLeft(): State {
    const fixture = join(import.meta.dirname, '__fixtures__/released.json');
    const left = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const text = readFileSync(fixture, 'utf8')
        .replaceAll('{day}', left.toISOString().slice(0, 10))
        .replace('{started}', String(left.getTime() - 102))
        .replace('{ended}', String(left.getTime()));
    const read: unknown = JSON.parse(text);
    if (!isState(read)) {
        throw new Error('the state v0.1.0 left is not the one this proof keeps');
    }
    return read;
}

const state = stateLeft();

const apps = ['apt:tool', 'apt:codex', 'apt:gemini'];

// value: files written under a folder, each by its path there.
function put(root: string, files: Readonly<Record<string, string>>): void {
    for (const [name, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, name)), { recursive: true });
        writeFileSync(join(root, name), text);
    }
}

// value: the file v0.1.0 kept its memory in, with its own table, stamp and rows.
function remembered(file: string, filled: (text: string) => string): void {
    const db = new Database(file);
    try {
        db.run(state.table);
        db.run(`PRAGMA user_version = ${String(state.stamp)}`);
        for (const { document, key, store } of state.rows) {
            const bytes = new TextEncoder().encode(filled(JSON.stringify(document)));
            db.run('INSERT INTO row VALUES (?, ?, ?)', [store, key, bytes]);
        }
    } finally {
        db.close();
    }
    chmodSync(file, 0o600);
}

// value: the documents of a store, by key, as the memory holds them now.
function rowsOf(place: Place): readonly string[] {
    const db = new Database(join(place.state, 'memory.db'));
    try {
        const rows = db.query<{ name: string }, []>("SELECT store || ' ' || key AS name FROM row");
        return rows.all().map(({ name }) => name);
    } finally {
        db.close();
    }
}

// value: the copy of the skill this Spwn places for both agents, where they read it now: the same files, under the same mark.
const placedNow = Object.fromEntries(
    Object.entries(state.home)
        .filter(([path]) => path.startsWith('.codex/'))
        .map(([path, text]) => [path.replace('.codex/', '.agents/'), text]),
);

// value: the rows v0.1.0 wrote, as `rowsOf` names them.
const written = state.rows.map(({ key, store }) => `${store} ${key}`);

// value: this engine opened over what v0.1.0 left on this Mac and in the machine `dev` it made: its memory, its
// settings, the source it followed, the apps it installed and the skill it placed.
async function openedOn010(): Promise<{
    home: string;
    place: Place;
    stop: () => Promise<void>;
}> {
    const { engine, place, state: guest } = await openedOver('linux');
    await engine.stdin.end();
    await endedWithin(engine);
    const home = realHome(place);
    put(home, state.home);
    const sources = join(homed(), 'src');
    put(sources, state.source);
    const folder = folderAt(homed(), sources);
    put(join(place.data, 'settings'), state.settings);
    put(join(place.machines, 'vms/dev'), { 'config.json': '{"os":"linux"}' });
    writeFileSync(guest, JSON.stringify({ held: apps, ran: [], refused: [], system: 'linux' }));
    const file = join(place.state, 'memory.db');
    renameSync(file, join(homed(), 'fresh.db'));
    const commit = 'a'.repeat(40);
    remembered(file, (text) => text.replace('{clone}', folder).replace('{commit}', commit));
    const again = await reopened(place);
    return {
        home,
        place,
        stop: async () => {
            await again.stdin.end();
            await endedWithin(again);
        },
    };
}

const codexs = '.codex/skills/lore/SKILL.md';
const geminis = '.gemini/skills/lore/SKILL.md';
const file = ['--on', 'dev', '@own/first'];

function data(place: Place, words: readonly string[], name: string): unknown {
    return dataOf(said(place, [...words, '--json']).stdout, name);
}

function planned(place: Place): { readonly lines: readonly string[]; readonly seen: string } {
    const { stdout } = said(place, ['machinefile', 'plan', ...file]);
    const lines = stdout.split('\n').map((line) => line.replace(/^plugins\t/u, ''));
    return { lines, seen: /--seen (?<seen>\S+)/u.exec(stdout)?.groups?.seen ?? '' };
}

const back = (agent: string): string =>
    `@own/lore: take back the skill lore of ${agent} from ~/.${agent}/skills/lore, where Spwn placed it, unless a file there changed; a link of yours to it from elsewhere will lead nowhere`;
const confirms =
    'Spwn installed these before it kept receipts: codex 1.0 (apt), gemini 1.0 (apt), tool 1.0 (apt). Confirm that they are still its copies, and it will update them again, and never remove them';
const stays =
    '@own/lore: ~/.gemini/skills/lore stays, since it changed or Spwn cannot tell that it did not: gemini may list the skill lore twice; remove that folder yourself if you no longer want it';

// invariant: the guard of all v0.1.0 wrote. The state it opens is what v0.1.0's own engine left (commit 6a81fcfb56),
// its rows and files copied as they were, but for the address of the source; the row of the vault, which asks a Mac's
// keychain, is written as that commit writes it. The Dock it set has its own (store/specs/dock/released). Both are
// deleted the day no Mac runs v0.1.0.
describe('released', () => {
    afterAll(unmade);

    test('what v0.1.0 left is read whole, and nothing of it is erased', async () => {
        // Given - this engine opened over it
        const { home, place, stop } = await openedOn010();

        // When - its machine starts and each thing it holds is asked
        const started = said(place, ['machines', 'start', 'dev']);
        const machines = data(place, ['machines', 'list'], 'machines');
        const secrets = data(place, ['vault', 'list'], 'secrets');
        const sources = data(place, ['sources', 'list'], 'sources');
        const zone = data(place, ['settings', 'show', 'timezone', '--on', 'dev'], 'value');
        const follows = data(place, ['machinefile', 'list', '--on', 'dev'], 'files');
        const plugins = data(place, ['plugins', 'list', '--on', 'dev'], 'plugins');
        const { lines } = planned(place);
        await stop();

        // Then - the machine, the secret, the source, the setting, the follow and the apps are there
        expect(outcome(started)).toStrictEqual([0, '']);
        const opened: unknown = expect.stringContaining('/Developer/harbour-fleet');
        expect({ follows, machines, plugins, secrets, sources, zone }).toMatchObject({
            follows: [{ file: '@own/first' }],
            machines: [
                ...thisMacHere,
                { id: 'dev', name: 'dev', state: 'running', system: 'linux' },
            ],
            plugins: [
                { names: ['codex'], plugin: '@own/codex' },
                { names: ['gemini'], plugin: '@own/gemini' },
                { names: ['tool'], plugin: '@own/tool' },
            ],
            secrets: [{ kind: 'token', name: 'npm-token' }],
            sources: [
                {
                    name: 'own',
                    path: opened,
                },
            ],
            zone: 'utc',
        });

        // Then - the plan names each app and each copy of the skill it placed, and nothing went
        const named = [confirms, back('codex'), back('gemini')];
        expect(named.filter((line) => !lines.includes(line))).toStrictEqual([]);
        const kept = rowsOf(place);
        expect(written.filter((row) => !kept.includes(row))).toStrictEqual([]);
        expect([codexs, geminis].filter((one) => !existsSync(join(home, one)))).toStrictEqual([]);
    }, 60_000);

    test('its apps update again once confirmed, and its skill moves but for the copy a person changed', async () => {
        // Given - the copy of one agent changed by its owner, and the new copy where both read it
        const { home, place, stop } = await openedOn010();
        said(place, ['machines', 'start', 'dev']);
        writeFileSync(join(home, geminis), 'mine');
        put(home, placedNow);

        // When - its file is applied, then its apps updated and one removed
        const { seen } = planned(place);
        const applied = said(place, ['machinefile', 'apply', ...file, '--seen', seen, '--yes']);
        const after = planned(place).lines;
        const updated = said(place, ['plugins', 'update', '--on', 'dev', '--confirm', 'dev']);
        const tool = ['@own/tool', '--on', 'dev', '--confirm', '@own/tool'];
        const removed = said(place, ['plugins', 'remove', ...tool]);
        await stop();

        // Then - the untouched copy went as the plan said, the changed one stays and what to do is said
        expect(outcome(applied)).toStrictEqual([0, '']);
        const changed = readFileSync(join(home, geminis), 'utf8');
        expect([existsSync(join(home, codexs)), changed]).toStrictEqual([false, 'mine']);
        expect(after.filter((line) => line.startsWith('@own/'))).toStrictEqual([stays]);

        // Then - the update leaves no app aside, and the removal gives the command for one Spwn cannot prove its own
        expect([updated.exit, updated.stdout]).toStrictEqual([0, 'machine\tdev\nsteps\nnone\n']);
        expect([removed.exit, removed.stdout]).toStrictEqual([
            0,
            'machine\tdev\nsteps\nnone\nnotices\n@own/tool: left tool, it was confirmed for updates only. To remove it yourself, run `sudo apt-get remove tool`\n',
        ]);
    }, 60_000);
});
