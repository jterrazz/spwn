import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Step } from '../../../../../kernel/step/step.ts';
import { bunned } from '../../../internal/domain/bunned.ts';
import { rusted } from '../../../internal/domain/rusted.ts';

const homes: string[] = [];
const plugin = '@fleet/tool';
const chosen = 'stable-aarch64-unknown-linux-gnu';

// value: a rustup that keeps its toolchains and its default where the real one does (1.26.0 on Ubuntu 24.04).
const rustup = String.raw`#!/bin/sh
h="$HOME/.rustup"; f="$h/settings.toml"
case "$1 $2" in
"default stable") mkdir -p "$h/toolchains/${chosen}" "$h/downloads" "$h/tmp" "$h/update-hashes"
    printf 'default_toolchain = "${chosen}"\nprofile = "default"\n\n[overrides]\n' >"$f" ;;
"default none") printf 'profile = "default"\n\n[overrides]\n' >"$f" ;;
"toolchain uninstall") rm -r "$h/toolchains/$3" ;;
*) exit 9 ;;
esac
`;

// value: a home with that rustup in its PATH, and what runs the words or a step of Spwn in it.
function ground() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-follows-'));
    homes.push(home);
    mkdirSync(join(home, 'bin'));
    writeFileSync(join(home, 'bin/rustup'), rustup);
    chmodSync(join(home, 'bin/rustup'), 0o755);
    const run = (words: readonly string[], more: Readonly<Record<string, string>> = {}) => {
        const env = { HOME: home, PATH: `${join(home, 'bin')}:/usr/bin:/bin`, ...more };
        const done = Bun.spawnSync([...words], { cwd: '/', env });
        return done.exitCode === 0 ? done.stdout.toString().trim() : `exit ${done.exitCode}`;
    };
    const carry = (step: Step) => run(step.run());
    return { carry, home, run };
}

// value: Rust's stable toolchain chosen by the person with their own hand.
function theirs({ run }: ReturnType<typeof ground>) {
    run(['rustup', 'default', 'stable']);
}

describe('follows', () => {
    afterEach(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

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
