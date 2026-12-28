import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../../../extension/strict.ts';
import { installing, removal } from '../../../__tests__/plugin/bench.ts';
import { chosen, forgotten, ground } from '../../../__tests__/plugin/ownership/rustup.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { changed, planned } from '../../../contract/documents.ts';
import { rusted } from '../../../internal/domain/rusted.ts';

const plugin = '@fleet/tool';
const rust = '@spwn/rustup';
const cargo = `.rustup/toolchains/${chosen}/bin/cargo`;

describe('cut', () => {
    afterEach(settled);

    afterAll(forgotten);

    // invariant: a fetch killed midway leaves nothing among the toolchains: the next install begins it again.
    test.each(['early', 'late'])('a fetch killed %s is repaired by the next install', (CUT) => {
        // Given - a step killed before its toolchain was whole, and the settings rustup writes when `cargo` is typed
        const one = ground();
        const put = one.carry(rusted.put(plugin), { CUT });
        const during = one.run(rusted.asks);
        writeFileSync(join(one.home, '.rustup/settings.toml'), 'profile = "default"\n');

        // When - the step runs again, and the toolchain is then taken back
        const again = one.carry(rusted.put(plugin));
        const there = existsSync(join(one.home, cargo));
        const left = existsSync(join(one.home, '.rustup/.spwn'));
        const after = one.run(rusted.asks);
        const back = one.carry(rusted.back(plugin));

        // Then - it is whole, as Spwn placed it, and nothing is left of it
        expect([put, during, again, there, left, after, back]).toStrictEqual([
            'failed',
            'cut',
            '',
            true,
            false,
            'placed',
            '',
        ]);
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test.each(['early', 'late'])('a removal clears a fetch killed %s, without rustup', (CUT) => {
        // Given - a step killed, and rustup gone since
        const one = ground();
        one.carry(rusted.put(plugin), { CUT });

        // When - it is taken back
        const back = one.carry(rusted.back(plugin), { PATH: '/nowhere' });

        // Then - nothing is left of it
        expect([back, existsSync(join(one.home, '.rustup'))]).toStrictEqual(['', false]);
    });

    // invariant: on another disk a move is a copy, so one killed midway leaves part of a toolchain, its mark with it: that
    // part is never among the toolchains.
    test('a toolchain cut as it is copied to another disk is not placed, and the next install repairs it', () => {
        // Given - a move that copies the mark and the first folder, then is killed with its step
        const one = ground();
        const half = join(one.home, 'half');
        writeFileSync(
            half,
            '#!/bin/sh\nfor to; do :; done; t=$to/$(basename "$1"); mkdir -p "$t"; cp "$1/.spwn" "$t/"; cp -R "$1/lib" "$t/"; kill -9 $PPID\n',
            { mode: 0o755 },
        );
        const cutting = rusted
            .put(plugin)
            .run()
            .map((word) => word.replaceAll('/bin/mv ', `${half} `));
        const put = one.run(cutting);
        const during = one.run(rusted.asks);

        // When - the step runs again whole
        const again = one.carry(rusted.put(plugin));
        const after = one.run(rusted.asks);
        const there = [
            ...readdirSync(join(one.home, '.rustup/toolchains')),
            existsSync(join(one.home, cargo)),
        ];

        // Then - it is the one toolchain, whole, and it goes with all that Spwn brought
        expect([put, during, again, after, there]).toStrictEqual([
            'failed',
            'cut',
            '',
            'placed',
            [chosen, true],
        ]);
        expect([
            one.carry(rusted.back(plugin)),
            existsSync(join(one.home, '.rustup')),
        ]).toStrictEqual(['', false]);
    });

    test('a removal clears a copy to another disk that was killed', () => {
        // Given - what such a copy leaves
        const one = ground();
        one.carry(rusted.put(plugin), { CUT: 'late' });
        mkdirSync(join(one.home, `.rustup/toolchains/.spwn.1/${chosen}`), { recursive: true });

        // When - it is taken back
        const back = one.carry(rusted.back(plugin));

        // Then - nothing is left of it
        expect([back, existsSync(join(one.home, '.rustup'))]).toStrictEqual(['', false]);
    });

    // invariant: a mark is there only for a toolchain Spwn saw answer: a fetch that gives none leaves no word of itself.
    test.each(['offline', 'hollow'])('a fetch that ends %s leaves nothing', (CUT) => {
        // Given - a home where rustup was never used
        const one = ground();

        // When - the fetch gives no toolchain that answers
        const put = one.carry(rusted.put(plugin), { CUT });

        // Then - the step fails, and the home is as before
        expect([put, existsSync(join(one.home, '.rustup'))]).toStrictEqual(['failed', false]);
    });

    // invariant: a toolchain Spwn did not place stays, whatever a fetch of its own left before it, and whole or not.
    test.each([
        ['offline', ['cargo', 'rustc']],
        ['early', ['cargo', 'rustc']],
        ['late', ['cargo', 'rustc']],
        ['late', ['cargo']],
        ['late', []],
    ])('after a fetch cut %s, a toolchain a project brought with %j stays', (CUT, programs) => {
        // Given - that fetch, then the same toolchain fetched by a project of the person
        const one = ground();
        one.carry(rusted.put(plugin), { CUT });
        one.byProject(...programs);
        const tree = () => one.run(['/usr/bin/find', join(one.home, '.rustup/toolchains')]);
        const before = tree();

        // When - Spwn looks, and both steps run all the same
        const state = one.run(rusted.asks);
        const exits = [one.carry(rusted.put(plugin)), one.carry(rusted.back(plugin))];

        // Then - it is another's, and nothing moved
        expect([state, exits, tree()]).toStrictEqual(['mute', ['', ''], before]);
    });

    test('a toolchain that came while Spwn fetched is the one that stays', () => {
        // Given - a project that brings its own during the fetch
        const one = ground();
        const MEANWHILE = `mkdir -p "$HOME/.rustup/toolchains/${chosen}/theirs"`;

        // When - the step runs, then the one that takes back
        const put = one.carry(rusted.put(plugin), { MEANWHILE });
        const back = one.carry(rusted.back(plugin));

        // Then - theirs is there, and nothing of Spwn
        const left = one.run(['/bin/ls', '-A', join(one.home, '.rustup')]);
        const theirs = one.run(['/bin/ls', join(one.home, '.rustup/toolchains', chosen)]);
        expect([put, back, left, theirs]).toStrictEqual(['', '', 'toolchains', 'theirs']);
    });

    test('a second fetch during the first leaves one whole toolchain', () => {
        // Given - the very same step, run while the first one fetches
        const one = ground();
        const file = join(one.home, 'again');
        writeFileSync(file, rusted.put(plugin).run()[2] ?? '');
        const MEANWHILE = `(unset RUSTUP_HOME MEANWHILE; /bin/sh ${file}) && [ -d "$t/lib" ] || exit 1`;

        // When - both run
        const put = one.carry(rusted.put(plugin), { MEANWHILE });

        // Then - the one there answers, is Spwn's, and goes whole
        expect([put, one.run(rusted.asks), existsSync(join(one.home, cargo))]).toStrictEqual([
            '',
            'placed',
            true,
        ]);
        one.carry(rusted.back(plugin));
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test('a toolchain placed whole and not yet the default is made so, or taken back', () => {
        // Given - a step killed between the two, which leaves the folder of its fetch
        const one = ground();
        const cutShort = () => {
            one.run(['rustup', 'default', 'none']);
            mkdirSync(join(one.home, '.rustup/.spwn/made.999999'), { recursive: true });
        };
        one.carry(rusted.put(plugin));
        cutShort();
        const state = one.run(rusted.asks);

        // When - the step runs again, and later the one that takes back
        const put = one.carry(rusted.put(plugin));
        const after = one.run(rusted.asks);
        cutShort();
        const back = one.carry(rusted.back(plugin));

        // Then - each ended it
        expect([state, put, after, back]).toStrictEqual(['cut', '', 'placed', '']);
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    // invariant: a step killed once its toolchain stands leaves the folders of its fetch: the one that ends it takes them
    // back, only those Spwn made for a step that no longer runs, and with nothing of a person's in them.
    test.each([
        ['nothing else', []],
        ['a file of a person', ['notes.md']],
    ])('the folders of a fetch cut before the default go, with %s in them', (_what, left) => {
        // Given - a step killed right after the rename of its toolchain
        const one = ground();
        const last = join(one.home, 'last');
        writeFileSync(last, '#!/bin/sh\nmv "$1" "$2"; kill -9 $PPID\n', { mode: 0o755 });
        const put = one.run(
            rusted
                .put(plugin)
                .run()
                .map((word) => word.replace('/bin/mv "$by/', () => `${last} "$by/`)),
        );
        const own = join(one.home, '.rustup/.spwn');
        const [cut = 'none'] = readdirSync(own);
        for (const file of left) {
            writeFileSync(join(own, cut, file), 'mine');
        }
        const before = [
            one.run(rusted.asks),
            readdirSync(join(one.home, '.rustup/toolchains')).length,
        ];

        // When - the step runs again
        const again = one.carry(rusted.put(plugin));

        // Then - the toolchain is the default, and what is left is the person's alone
        expect([put, again, one.run(rusted.asks)]).toStrictEqual(['failed', '', 'placed']);
        expect(before).toStrictEqual(['cut', 2]);
        expect(readdirSync(join(one.home, '.rustup/toolchains'))).toStrictEqual([chosen]);
        expect(existsSync(own) ? readdirSync(join(own, cut)) : []).toStrictEqual(left);
    });

    test('the folder of a fetch that still runs stays, and one Spwn did not name', () => {
        // Given - a toolchain whole and not the default, beside both
        const one = ground();
        one.carry(rusted.put(plugin));
        one.run(['rustup', 'default', 'none']);
        const living = `kept.${process.pid}`;
        for (const name of [living, 'mine']) {
            mkdirSync(join(one.home, '.rustup/.spwn', name), { recursive: true });
        }

        // When - the step runs again
        const again = one.carry(rusted.put(plugin));

        // Then - both are there
        expect([again, readdirSync(join(one.home, '.rustup/.spwn')).toSorted()]).toStrictEqual([
            '',
            [living, 'mine'],
        ]);
    });

    // invariant: a link may lead to a person's folder, whose files have the names a fetch writes: nothing behind it goes.
    test('what a link named as the folder of a fetch leads to stays whole', () => {
        // Given - a toolchain not yet the default, and such links to a folder of the person, for a process that is gone
        const one = ground();
        one.carry(rusted.put(plugin));
        one.run(['rustup', 'default', 'none']);
        const { pid } = Bun.spawnSync(['/bin/sh', '-c', ':']);
        const theirs = join(one.home, 'theirs');
        for (const name of ['downloads', 'tmp', 'update-hashes']) {
            mkdirSync(join(theirs, name), { recursive: true });
            writeFileSync(join(theirs, name, 'notes.md'), 'mine');
        }
        writeFileSync(join(theirs, 'settings.toml'), 'mine');
        mkdirSync(join(one.home, '.rustup/.spwn'));
        for (const name of [`.spwn/made.${pid}`, `.spwn/kept.${pid}`, `toolchains/.spwn.${pid}`]) {
            symlinkSync(theirs, join(one.home, '.rustup', name));
        }
        const tree = () => one.run(['/usr/bin/find', theirs]);
        const before = tree();

        // When - the step runs again
        const again = one.carry(rusted.put(plugin));

        // Then - the toolchain is the default, and every file of the person is there
        expect([again, one.run(rusted.asks), tree()]).toStrictEqual(['', 'placed', before]);
    });

    test('a default that is not there is said as one that cannot answer', () => {
        // Given - a default whose toolchain is gone
        const one = ground();
        mkdirSync(join(one.home, '.rustup'));
        writeFileSync(join(one.home, '.rustup/settings.toml'), 'default_toolchain = "nightly"\n');

        // Then - it is not a toolchain that answers
        expect(one.run(rusted.asks)).toBe('mute');
    });

    test('without rustup, the toolchain it fetched is left whole and the step ends well', () => {
        // Given - a toolchain Spwn fetched, and rustup taken away by hand
        const one = ground();
        one.carry(rusted.put(plugin));
        const gone = { PATH: '/nowhere' };

        // When - it is looked at and taken back
        const state = one.run(rusted.asks, gone);
        const back = one.carry(rusted.back(plugin), gone);

        // Then - it is there
        expect([state, back, existsSync(join(one.home, cargo))]).toStrictEqual(['lone', '', true]);
    });

    // invariant: a package a person took away never keeps its plugin: what is left is named, and the removal goes on.
    test('rustup taken away by hand is removed all the same, its toolchain named', async () => {
        // Given - a Linux whose person removed the package Spwn installed
        const dev = inWorld('linux');
        await dev.command(...installing(rust));
        dev.held.delete('apt:rustup');

        // When - its removal is planned, then done
        const [exit, plan] = await dev.command(...removal(rust), '--plan');
        const [done, answer, refusal] = await dev.command(...removal(rust));
        const [, listed] = await dev.command('plugins', 'list', '--on', 'dev');

        // Then - both name what stays, and no record of it is left
        const says =
            '@spwn/rustup: rustup is no longer there to take back the Rust toolchain Spwn fetched, so ~/.rustup stays whole. Delete that folder yourself if you no longer want it';
        expect([exit, done, refusal, listed.includes(rust)]).toStrictEqual([0, 0, '', false]);
        expect(plan).toContain(says);
        expect(JSON.stringify(strict(answer, changed).notices)).toContain(says);
        expect(answer).not.toContain('remove the Rust toolchain');
    });

    test('a removal after a fetch cut takes back what is left of it', async () => {
        // Given - a rustup installed, whose fetch was cut
        const dev = inWorld('linux');
        await dev.command(...installing(rust));
        dev.held.delete('rust:spwn');
        dev.held.add('rust:cut');

        // When - it is removed
        const [exit, answer] = await dev.command(...removal(rust));

        // Then - its step comes first, and nothing is left
        expect([exit, dev.held.has('rust:cut'), dev.held.has('apt:rustup')]).toStrictEqual([
            0,
            false,
            false,
        ]);
        expect(strict(answer, changed).steps[0]?.does).toBe(
            'remove the Rust toolchain Spwn fetched into ~/.rustup for @spwn/rustup',
        );
    });

    test('an install repairs a toolchain cut midway, and says one that is not its own', async () => {
        // Given - a rustup installed, whose fetch was cut
        const dev = inWorld('linux');
        await dev.command(...installing(rust));
        dev.held.delete('rust:spwn');
        dev.held.add('rust:cut');

        // When - it is installed again, then planned and installed beside a broken toolchain of the person
        const [exit] = await dev.command(...installing(rust));
        const repaired = [dev.held.has('rust:cut'), dev.held.has('rust:spwn')];
        dev.held.delete('rust:spwn');
        dev.held.add('rust:mute');
        const [, plan] = await planOf(dev, rust);
        const [over, answer] = await dev.command(...installing(rust));

        // Then - the first is whole, and the second is said and left
        expect([exit, repaired]).toStrictEqual([0, [false, true]]);
        expect(strict(plan, planned).steps).toStrictEqual([]);
        expect([over, strict(answer, changed).steps]).toStrictEqual([0, []]);
        const says = 'so cargo does not answer everywhere and Spwn changes nothing';
        expect([plan, answer].map((one) => one.includes(says))).toStrictEqual([true, true]);
    });
});
