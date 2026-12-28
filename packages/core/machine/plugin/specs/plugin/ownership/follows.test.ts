import { chmodSync, existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { chosen, forgotten, ground } from '../../../__tests__/plugin/ownership/rustup.ts';
import { bunned } from '../../../internal/domain/bunned.ts';
import { rusted } from '../../../internal/domain/rusted.ts';

const plugin = '@fleet/tool';

// value: Rust's stable toolchain chosen by the person with their own hand.
function theirs({ run }: ReturnType<typeof ground>) {
    run(['rustup', 'default', 'stable']);
}

describe('follows', () => {
    afterEach(forgotten);

    test('a rustup gets its stable toolchain where none is chosen, and a removal takes it all back', () => {
        // Given - a home where rustup was never used
        const one = ground();
        const before = one.run(rusted.asks);

        // When - the toolchain is fetched, looked at, and taken back
        const put = one.carry(rusted.put(plugin));
        const during = one.run(rusted.asks);
        const back = one.carry(rusted.back(plugin));

        // Then - nothing is left of it
        expect([before, put, during, back]).toStrictEqual(['lacks', '', 'placed', '']);
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test('a folder of rustup that was there before stays, without the toolchain', () => {
        // Given - a folder with a word of the person and no toolchain
        const one = ground();
        mkdirSync(join(one.home, '.rustup'));
        writeFileSync(join(one.home, '.rustup/theirs'), 'mine');

        // When - the toolchain is fetched and taken back
        const exits = [one.carry(rusted.put(plugin)), one.carry(rusted.back(plugin))];

        // Then - the folder is there, its toolchain gone, and it lacks one again
        expect(exits).toStrictEqual(['', '']);
        expect(existsSync(join(one.home, '.rustup/theirs'))).toBe(true);
        expect(readdirSync(join(one.home, '.rustup/toolchains'))).toStrictEqual([]);
        expect(one.run(rusted.asks)).toBe('lacks');
    });

    // invariant: a toolchain a person chose, by any of the ways rustup knows, is neither changed nor taken away.
    test.each([
        ['a default of theirs', theirs, {}],
        [
            'a second toolchain beside the one of Spwn',
            (one: ReturnType<typeof ground>) => {
                one.carry(rusted.put(plugin));
                mkdirSync(join(one.home, '.rustup/toolchains/nightly'));
            },
            {},
        ],
        [
            'another default since',
            (one: ReturnType<typeof ground>) => {
                one.carry(rusted.put(plugin));
                mkdirSync(join(one.home, '.rustup/toolchains/nightly/bin'), { recursive: true });
                writeFileSync(join(one.home, '.rustup/toolchains/nightly/bin/cargo'), '');
                chmodSync(join(one.home, '.rustup/toolchains/nightly/bin/cargo'), 0o755);
                writeFileSync(
                    join(one.home, '.rustup/settings.toml'),
                    'default_toolchain = "nightly"\n',
                );
            },
            {},
        ],
        [
            'a toolchain for one folder',
            (one: ReturnType<typeof ground>) => {
                one.carry(rusted.put(plugin));
                const file = join(one.home, '.rustup/settings.toml');
                writeFileSync(file, `"/home/me/work" = "${chosen}"\n`, { flag: 'a' });
            },
            {},
        ],
        ['one of the environment', () => {}, { RUSTUP_TOOLCHAIN: 'nightly' }],
    ])('%s is left as it is', (_what, lay, more) => {
        // Given - that choice
        const one = ground();
        lay(one);
        const tree = () => one.run(['/usr/bin/find', one.home]);
        const before = tree();

        // When - Spwn looks, and both steps run all the same
        const state = one.run(rusted.asks, more);
        const exits = [rusted.put(plugin), rusted.back(plugin)].map((step) =>
            one.run(step.run(), more),
        );

        // Then - it is another's, and nothing moved
        expect([state, exits, tree()]).toStrictEqual(['other', ['', ''], before]);
    });

    test('bun has its link in the folder of the links, and a removal takes that link alone', () => {
        // Given - Bun as its maker's installer lays it
        const one = ground();
        const soon = one.run(bunned.asks);
        mkdirSync(join(one.home, '.bun/bin'), { recursive: true });
        writeFileSync(join(one.home, '.bun/bin/bun'), '#!/bin/sh\necho bun here\n');
        chmodSync(join(one.home, '.bun/bin/bun'), 0o755);
        const before = one.run(bunned.asks);

        // When - it is linked, run and taken back
        const put = one.carry(bunned.put(plugin));
        const ran = one.run([join(one.home, '.local/bin/bun')]);
        const during = one.run(bunned.asks);
        const back = one.carry(bunned.back(plugin));

        // Then - it answered there, and Bun itself stays
        expect([soon, before, put, ran, during, back]).toStrictEqual([
            'soon',
            'lacks',
            '',
            'bun here',
            'placed',
            '',
        ]);
        expect(readdirSync(join(one.home, '.local/bin'))).toStrictEqual([]);
        expect(existsSync(join(one.home, '.bun/bin/bun'))).toBe(true);
    });

    test.each([
        [
            'a file',
            (at: string) => {
                writeFileSync(at, 'mine');
            },
        ],
        [
            'a link of theirs',
            (at: string) => {
                symlinkSync('/nowhere', at);
            },
        ],
    ])('%s of the person named bun is never replaced nor removed', (_what, lay) => {
        // Given - that name already taken
        const one = ground();
        mkdirSync(join(one.home, '.local/bin'), { recursive: true });
        mkdirSync(join(one.home, '.bun/bin'), { recursive: true });
        writeFileSync(join(one.home, '.bun/bin/bun'), '');
        chmodSync(join(one.home, '.bun/bin/bun'), 0o755);
        lay(join(one.home, '.local/bin/bun'));
        const words = ['/bin/ls', '-l', join(one.home, '.local/bin/bun')];
        const before = one.run(words);

        // When - both steps run
        const exits = [one.carry(bunned.put(plugin)), one.carry(bunned.back(plugin))];

        // Then - it is another's, as it was
        expect([one.run(bunned.asks), exits, one.run(words)]).toStrictEqual([
            'other',
            ['', ''],
            before,
        ]);
    });
});
