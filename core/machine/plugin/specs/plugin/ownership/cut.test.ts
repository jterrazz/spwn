import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../../../extension/strict.ts';
import { changed, planned } from '../../../contract/documents.ts';
import { rusted } from '../../../internal/domain/rusted.ts';
import { installing, removal } from '../__setup__/bench.ts';
import { inWorld, planOf } from '../__setup__/store.ts';
import { chosen, forgotten, ground } from './__setup__/rustup.ts';

const plugin = '@fleet/tool';
const rust = '@spwn/rustup';
const cargo = `.rustup/toolchains/${chosen}/bin/cargo`;

describe('cut', () => {
    afterEach(settled);

    afterAll(forgotten);

    // invariant: a fetch cut midway is Spwn's to end or to clear: the next install begins it again from nothing.
    test.each(['early', 'late'])('a fetch cut %s is repaired by the next install', (CUT) => {
        // Given - a fetch that ended before its toolchain was whole
        const one = ground();
        const put = one.carry(rusted.put(plugin), { CUT });
        const during = one.run(rusted.asks);

        // When - the step runs again, and the toolchain is then taken back
        const again = one.carry(rusted.put(plugin));
        const there = existsSync(join(one.home, cargo));
        const after = one.run(rusted.asks);
        const back = one.carry(rusted.back(plugin));

        // Then - it is whole, as Spwn placed it, and nothing is left of it
        expect([put, during, again, there, after, back]).toStrictEqual([
            'exit 137',
            'cut',
            '',
            true,
            'placed',
            '',
        ]);
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test.each(['early', 'late'])('a removal clears a fetch cut %s, without rustup', (CUT) => {
        // Given - a fetch cut, and rustup gone since
        const one = ground();
        one.carry(rusted.put(plugin), { CUT });

        // When - it is taken back
        const back = one.carry(rusted.back(plugin), { PATH: '/nowhere' });

        // Then - nothing is left of it
        expect([back, existsSync(join(one.home, '.rustup'))]).toStrictEqual(['', false]);
    });

    test('a toolchain cut midway that Spwn did not fetch is said, and left', () => {
        // Given - a person's own fetch, cut, beside no word of Spwn
        const one = ground();
        one.run(['rustup', 'default', 'stable'], { CUT: 'late' });
        const tree = () => one.run(['/usr/bin/find', one.home]);
        const before = tree();

        // When - Spwn looks, and both steps run all the same
        const state = one.run(rusted.asks);
        const exits = [one.carry(rusted.put(plugin)), one.carry(rusted.back(plugin))];

        // Then - nothing moved
        expect([state, exits, tree()]).toStrictEqual(['mute', ['', ''], before]);
    });

    test('a second toolchain beside a fetch cut makes it a choice of the person', () => {
        // Given - a fetch of Spwn cut, then a toolchain of theirs with no default
        const one = ground();
        one.carry(rusted.put(plugin), { CUT: 'late' });
        mkdirSync(join(one.home, '.rustup/toolchains/nightly'));

        // When - both steps run
        const exits = [one.carry(rusted.put(plugin)), one.carry(rusted.back(plugin))];

        // Then - both toolchains stay
        const there = ['nightly', chosen].map((name) =>
            existsSync(join(one.home, '.rustup/toolchains', name)),
        );
        expect([one.run(rusted.asks), exits, there]).toStrictEqual([
            'mute',
            ['', ''],
            [true, true],
        ]);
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
        const says = 'so cargo does not answer and Spwn changes nothing';
        expect([plan, answer].map((one) => one.includes(says))).toStrictEqual([true, true]);
    });
});
