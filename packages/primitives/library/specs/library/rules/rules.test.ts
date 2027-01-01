import { background } from '@spwn/core/kernel/confirmation/context';

import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { shipped } from '../../../__tests__/library/sources.ts';
import { read } from '../../../internal/application/layout.ts';
import { addressed, same } from '../../../internal/domain/address.ts';
import { fileOf, references, said, summary } from '../../../internal/domain/layout.ts';
import { inside, named } from '../../../internal/domain/name.ts';

const context = background();

// value: what a check throws, its words, or undefined when it throws nothing.
function refusal(check: () => unknown): string | undefined {
    try {
        check();
        return undefined;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what the fault of a text kept beside a file says.
const keptSays = (file: string): string =>
    `a text Spwn kept when a change to \`${file}\` was cut short, which nothing uses: read it, keep what you want of it in \`${file}\`, then you may delete it`;

describe('rules', () => {
    // invariant: a name says its source and nothing else picks one: bare is the owner's, `@spwn/` ships, `@<source>/` is
    // shared, and every other spelling is refused, never read as one of them.
    test('testANameSaysItsSource', () => {
        // Given - names of each source, and spellings that are none
        const sourced = {
            'agent-ready': 'yours agent-ready',
            '@spwn/agent-ready': 'spwn agent-ready',
            '@acme/lint': 'acme lint',
            'ubuntu-24.04': 'yours ubuntu-24.04',
        };
        const refused = [
            '',
            'Dev',
            '@spwn',
            '@spwn/',
            '@yours/x',
            '@/x',
            '../x',
            'a..b',
            '@spwn/../x',
            'a/b',
            '@a/b/c',
            '-x',
            '@Spwn/x',
        ];

        // When - each is read as a name
        const names = Object.keys(sourced).map((written) => {
            const name = named(written);
            return [`${name.listed()} ${name.base}`, name.toString()];
        });
        const taken = refused.filter((written) => refusal(() => named(written)) === undefined);

        // Then - each name says its source and is written back as it was, and no other spelling is read
        expect(names).toStrictEqual(
            Object.entries(sourced).map(([written, want]) => [want, written]),
        );
        expect(taken).toStrictEqual([]);
    });

    // invariant: a shared source is reached over https or ssh alone, and an address that carries a sign-in is refused
    // without being said back.
    test('testASourceIsReachedOverHttpsOrSshAlone', () => {
        // Given - addresses over https or ssh, addresses of anything else, and addresses that carry a sign-in
        const accepted = [
            'https://github.com/acme/tools.git',
            'ssh://git@github.com/acme/tools.git',
            'git@github.com:acme/tools.git',
        ];
        const refused = [
            'github.com:acme/tools',
            'SSH://git@github.com/acme/tools.git',
            'HTTPS://github.com/acme/tools.git',
            '-x@host:p',
            'file:///srv/tools',
            'http://github.com/acme/tools.git',
            'git://github.com/acme/tools.git',
            'ext::sh -c touch% /tmp/x',
            '/srv/tools',
            './tools',
            '../tools',
            '-uhelp',
            'fd::17',
            'https://',
            'ssh://:22/x',
        ];
        const signed = [
            'https://me:secret@github.com/a/b.git',
            'https://secret@github.com/a/b.git',
            'ssh://me:secret@github.com/a/b.git',
            'me:secret@github.com:a/b.git',
        ];

        // When - each is checked
        const kept = accepted.map((written) => refusal(() => addressed(written)));
        const taken = refused.filter((written) => refusal(() => addressed(written)) === undefined);
        const told = signed.map((written) => refusal(() => addressed(written)) ?? 'accepted');

        // Then - the first are kept, the others refused, a sign-in refused unsaid, one repository however written
        expect(kept).toStrictEqual(accepted.map(() => undefined));
        expect(taken).toStrictEqual([]);
        expect(told.filter((one) => one === 'accepted' || one.includes('secret'))).toStrictEqual(
            [],
        );
        expect(same('git@github.com:Acme/tools.git', 'ssh://git@GitHub.com/Acme/tools/')).toBe(
            true,
        );
        expect(same('https://github.com/acme/tools.git', 'https://github.com/acme/other.git')).toBe(
            false,
        );
    });

    // invariant: an address carries no secret by any other form: a query or a fragment, which may hold a token, and an
    // ssh user other than `git`, which may be one, are each refused as a sign-in, and the refusal never says what they
    // carried.
    test('an address with a query, a fragment or an ssh user other than git is refused as a sign-in, unsaid', () => {
        // Given - addresses that carry a token after a `?`, after a `#`, or as the user of either ssh form
        const signed = [
            'https://github.com/acme/fleet.git?token=T0KEN',
            'https://github.com/acme/fleet.git?T0KEN',
            'https://github.com/acme/fleet.git#T0KEN',
            'ssh://git@github.com/acme/fleet.git?T0KEN',
            'git@github.com:acme/fleet.git?T0KEN',
            'git@github.com:acme/fleet.git#T0KEN',
            'T0KEN@github.com:acme/fleet.git',
            'ssh://T0KEN@github.com/acme/fleet.git',
        ];

        // When - each is checked
        const told = signed.map((written) => refusal(() => addressed(written)) ?? 'accepted');

        // Then - each is refused as a sign-in, and no refusal says the token
        expect(told.filter((one) => !one.startsWith('library.signed-address'))).toStrictEqual([]);
        expect(told.filter((one) => one.includes('T0KEN'))).toStrictEqual([]);
        expect(refusal(() => addressed('ssh://github.com/acme/fleet.git'))).toBeUndefined();
    });

    // invariant: what stands before the last `@` of an address may be a sign-in, whatever it holds, a `/` among it, so
    // a refusal never says it.
    test('a sign-in whose password holds a slash is refused, never said', () => {
        // Given - addresses of the short form and of a scheme whose password holds a `/`, an `@` or both
        const signed = [
            'T0:K/EN@github.com:acme/fleet.git',
            'git:T0/KEN@github.com:acme/fleet.git',
            'me:T0/K@EN@github.com:acme/fleet.git',
            'ssh://me:T0/KEN@github.com/acme/fleet.git',
            'ssh://me:T0@KEN@github.com/acme/fleet.git',
            'https://me:T0/KEN@github.com/acme/fleet.git',
        ];

        // When - each is checked
        const told = signed.map((written) => refusal(() => addressed(written)) ?? 'accepted');

        // Then - each is refused, and no refusal says any part of the password
        expect(told.filter((one) => one === 'accepted')).toStrictEqual([]);
        expect(told.filter((one) => one.includes('T0') || one.includes('KEN'))).toStrictEqual([]);
    });

    // invariant: the folder of a shared source is a path inside its repository as it is written: one that climbs is
    // refused, never clamped to the root of the repository.
    test('a folder of a source that climbs is refused, never clamped', () => {
        // Given - folders that climb, and folders inside
        const climbing = ['..', '../plugins', 'a/../../plugins', 'a/..'];
        const kept = { '': '', plugins: 'plugins', ' library/ ': 'library' };

        // When - each is read as the folder of a source
        const taken = climbing.filter((written) => refusal(() => inside(written)) === undefined);
        const cleaned = Object.keys(kept).map((written) => inside(written));

        // Then - each that climbs is refused, and each inside is read as its path
        expect([taken, cleaned]).toStrictEqual([[], Object.values(kept)]);
    });

    // invariant: a source is read whole, and each fault of its layout is said of its file, in the order of the files.
    test('testTheLayoutOfASourceIsSaidFileByFile', async () => {
        // Given - a source that breaks the layout every way it can
        const tree = new Mapped({
            'README.md': '# A source\n',
            'loose.yaml': 'kind: plugin\n',
            'plugin/x.yaml': 'kind: plugin\n',
            'plugins/README.md': '# Plugins\n',
            'plugins/git.yaml': 'kind: plugin\nsummary: Git.\n',
            'plugins/git/effect.go': 'package git\n',
            'plugins/lonely/effect.go': 'package lonely\n',
            'plugins/named.yaml': 'kind: plugin\nname: named\n',
            'plugins/wrong.yaml': 'kind: pack\n',
            'plugins/bare.yaml': 'summary: No kind.\n',
            'plugins/notes.txt': 'notes\n',
            'plugins/Upper.yaml': 'kind: plugin\n',
            'plugins/numbered.yaml': 'kind: plugin\nformat: 2\n',
            'packs/far.yaml': "kind: pack\nplugins: ['@spwn/git', 'Bad Name']\n",
            'templates/broken.yaml': 'kind: template\nimage: [\n',
        });

        // When - it is read
        const [, faults] = await read(context, tree);
        const told = faults.map((fault) => said(fault));

        // Then - each fault is said of its file, in order, the broken file last; the folders named are the Machine's
        expect(told.slice(0, -1)).toStrictEqual([
            "packs/far.yaml: names `Bad Name`, which is no name of the Library: a bare name for a file of yours, `'@spwn/<name>'` for one that ships, `'@<source>/<name>'` for a shared one",
            'plugin/: it is not read: the folder of its kind is `plugins/`',
            'plugins/Upper.yaml: its name is not lowercase letters, digits, dots and dashes',
            'plugins/bare.yaml: it has no `kind`: a file of plugins opens with `kind: plugin`',
            'plugins/lonely/: an entry is one file, `plugins/<name>.yaml`, or a folder holding its manifest, `plugins/<name>/plugin.yaml`; any other folder only carries the files of the entry named like it',
            'plugins/named.yaml: `name` is no key of a file of the Library: it is named by its file, so remove the line',
            'plugins/notes.txt: a kind holds its files, `<name>.yaml`, and its README alone',
            'plugins/numbered.yaml: `format` is no key of a file of the Library: a file says its kind and no number, so remove the line',
            'plugins/wrong.yaml: it says `kind: pack`, and a file of plugins says `kind: plugin`',
        ]);
        expect(told.at(-1)).toStartWith('templates/broken.yaml: it is no YAML: ');
    });

    test('a text kept beside a file is no entry, and its fault says what it is and that it may go', async () => {
        // Given - what two cut changes left, and a name that only looks like one
        const tree = new Mapped({
            'machinefiles/web.yaml': 'kind: machinefile\n',
            'machinefiles/web.yaml.kept-0a1b2c3d.txt': 'kind: machinefile\n',
            'machinefiles/web.yaml.kept-notes.txt': 'notes\n',
            'plugins/git/plugin.yaml': 'kind: plugin\n',
            'plugins/git/plugin.yaml.kept-0a1b2c3d.txt': 'kind: plugin\n',
        });

        // When - it is read
        const [entries, faults] = await read(context, tree);

        // Then - the two files alone are entries, and each kept text says what to do with it
        expect(entries.map((entry) => fileOf(entry))).toStrictEqual([
            'machinefiles/web.yaml',
            'plugins/git/plugin.yaml',
        ]);
        expect(faults.map(({ says }) => says)).toStrictEqual([
            keptSays('web.yaml'),
            'a kind holds its files, `<name>.yaml`, and its README alone',
            keptSays('plugin.yaml'),
        ]);
    });

    // invariant: a plugin may be its own folder holding `plugin.yaml`, with nothing beside its manifest
    // but `files/`, `scripts/` and `bin/`; the file beside a folder stays valid, one name written both ways is refused,
    // and no other kind's folder is an entry.
    test('a plugin written as its own folder is an entry, holding its manifest and its three folders alone', async () => {
        // Given - a plugin of each form, one written both ways, a folder holding a stray file, a pack as a folder
        const tree = new Mapped({
            'plugins/inside/plugin.yaml': 'kind: plugin\nsummary: Inside.\n',
            'plugins/inside/files/zshrc.zsh': 'export A=1\n',
            'plugins/inside/scripts/install.sh': 'echo hi\n',
            'plugins/inside/bin/run': 'echo run\n',
            'plugins/beside.yaml': 'kind: plugin\nsummary: Beside.\n',
            'plugins/beside/settings.json': '{}\n',
            'plugins/both.yaml': 'kind: plugin\nsummary: Both.\n',
            'plugins/both/plugin.yaml': 'kind: plugin\nsummary: Both.\n',
            'plugins/messy/plugin.yaml': 'kind: plugin\nsummary: Messy.\n',
            'plugins/messy/zshrc.zsh': 'export A=1\n',
            'plugins/wrong/plugin.yaml': 'kind: pack\n',
            'packs/web/pack.yaml': 'kind: pack\n',
        });

        // When - it is read
        const [entries, faults] = await read(context, tree);

        // Then - the folder and the file beside are entries, each named once; every other form is said
        expect(entries.map((entry) => fileOf(entry))).toStrictEqual([
            'plugins/beside.yaml',
            'plugins/both.yaml',
            'plugins/inside/plugin.yaml',
            'plugins/messy/plugin.yaml',
            'plugins/wrong/plugin.yaml',
        ]);
        expect(faults.map((fault) => said(fault))).toStrictEqual([
            'packs/web/: an entry is one file, `packs/<name>.yaml`; a folder only carries the files of the entry named like it',
            'plugins/both/: one plugin is written once: `plugins/both.yaml` beside the folder, or `plugins/both/plugin.yaml` inside it, never both',
            "plugins/messy/zshrc.zsh: a plugin's folder holds its manifest `plugin.yaml` and, beside it, only the folders `bin/`, `files/`, `scripts/`",
            'plugins/wrong/plugin.yaml: it says `kind: pack`, and a file of plugins says `kind: plugin`',
        ]);
    });

    // invariant: the program's own store holds the layout of every source, fault for fault none.
    test('testWhatShipsHoldsTheLayout', async () => {
        // Given - what ships
        const tree = shipped();

        // When - it is read
        const [, faults] = await read(context, tree);

        // Then - it holds no fault
        expect(faults).toStrictEqual([]);
    });

    // invariant: the kinds of the Library are a closed list: a folder of any other name is
    // left aside, nothing in it is read, and nothing is said of it.
    test('a source holds the kinds of the Library alone: a folder of any other name is left aside', async () => {
        // Given - a source that holds a pack and a README, notes and two folders the Library does not name
        const tree = new Mapped({
            'packs/web.yaml': 'kind: pack\n',
            'README.md': '# A project\n',
            'notes.txt': 'Notes.\n',
            'recipes/ship.yaml': 'kind: recipe\n',
            'boxes/dig.yaml': 'kind: box\n',
        });

        // When - it is read
        const [entries, faults] = await read(context, tree);

        // Then - the pack alone is an entry, and nothing is said of the rest
        expect([
            entries.map((entry) => entry.base),
            faults.map((fault) => said(fault)),
        ]).toStrictEqual([['web'], []]);
    });

    // invariant: a file of the Library is one document of keys; a list or a text is no file of the Library, said so.
    test('a document that is a list or a text is no file of the Library', async () => {
        // Given - a pack written as a list, and one written as a text
        const tree = new Mapped({
            'packs/listed.yaml': '- kind\n- pack\n',
            'packs/said.yaml': 'a pack\n',
        });

        // When - it is read
        const [, faults] = await read(context, tree);

        // Then - each is no YAML of the Library, in words of the port's own
        expect(faults.map((fault) => said(fault))).toStrictEqual([
            'packs/listed.yaml: it is no YAML: the document is a list, not a map of keys',
            'packs/said.yaml: it is no YAML: the document is a value, not a map of keys',
        ]);
    });

    // invariant: a summary and a name are texts as the kernel's reader reads a document: a summary written as a number
    // is none, and a name written as a date is that time, which is no name of the Library.
    test('a summary or a name a file writes as no text is read as the kernel reads it', () => {
        // Given - a plugin whose summary is a number, and a pack whose image is a date
        const encoder = new TextEncoder();
        const numbered = encoder.encode('kind: plugin\nsummary: 5\n');
        const dated = encoder.encode('kind: pack\nimage: 2001-12-14\n');

        // When - each is read
        const told = [summary(numbered), references(dated)];

        // Then - the summary is none, and the name is the time
        expect(told).toStrictEqual(['', ['2001-12-14T00:00:00Z']]);
    });
});
