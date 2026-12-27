import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const store = join(import.meta.dir, '../../../machines/plugins');
const script = readFileSync(join(store, 'qmd/scripts/install.sh'), 'utf8');
const day = /^day=(?<day>\S+)$/mu.exec(script)?.groups?.day ?? '';
const placed = 'qmd-2.9.0-2026-12-21';

// value: mise as it answered in an ubuntu:24.04 on 2026-12-24: qmd as it stood after stdout-update 4.1.2 is refused, with
// status 1 and nothing placed, unless the caller turned the check off.
const mise = String.raw`#!/bin/sh
set -eu
env | grep '^MISE_' >> "$HOME/asked" || true
echo "$*" >> "$HOME/asked"
case "$*" in *trust_polic* | *shell_out*) old=yes ;; *) old= ;; esac
day=$(printf '%s' "$*" | sed -n 's/.*minimum_release_age=\([0-9-]*\).*/\1/p')
if [ -z "$old" ] && [ "$(printf '%s' "$day" | tr -d -)" -gt 20261222 ]; then
    echo 'ERR_AUBE_TRUST_DOWNGRADE stdout-update@4.1.2: trust downgrade' >&2
    exit 1
fi
for last; do :; done
mkdir -p "$last/node_modules/.bin"
printf '#!/bin/sh\necho qmd 2.9.0\n' > "$last/node_modules/.bin/qmd"
chmod +x "$last/node_modules/.bin/qmd"
`;

const homes: string[] = [];

function guest(holds: 'mise' | 'nothing') {
    const home = mkdtempSync(join(tmpdir(), 'qmd-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    mkdirSync(bin, { recursive: true });
    if (holds === 'mise') {
        writeFileSync(join(bin, 'mise'), mise, { mode: 0o755 });
    }
    const run = (body: string): readonly [number, string] => {
        const ran = Bun.spawnSync(['sh', '-c', body], {
            env: { HOME: home, PATH: '/usr/bin:/bin' },
        });
        return [ran.exitCode ?? -1, ran.stderr.toString()];
    };
    const share = () => {
        const at = join(home, '.local/share');
        return existsSync(at) ? readdirSync(at) : [];
    };
    return { bin, home, run, share };
}

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

describe('qmd', () => {
    test('qmd is taken as its packages stood on the day written, and a second run asks for nothing', () => {
        // Given - a machine with mise
        const { bin, home, run, share } = guest('mise');

        // When - the script runs twice
        const both = [run(script), run(script)];

        // Then - one folder and one link, and mise was asked once
        expect(both).toStrictEqual([
            [0, ''],
            [0, ''],
        ]);
        expect(share()).toStrictEqual([placed]);
        expect(readlinkSync(join(bin, 'qmd'))).toBe(
            join(home, '.local/share', placed, 'node_modules/.bin/qmd'),
        );
        const asked = readFileSync(join(home, 'asked'), 'utf8').trim().split('\n');
        expect(asked).toHaveLength(1);
        expect(asked[0]).toMatch(
            /^-C \/ --yes install-into npm:@tobilu\/qmd\[minimum_release_age=2026-12-21\]@2\.9\.0 \S+$/u,
        );
    });

    // invariant: the check of mise stays on: a package whose publication lost its proof is refused, and nothing is placed.
    test('a day on which a package has lost its proof is refused by mise, and nothing is placed', () => {
        // Given - the same script, asking for the packages of a later day
        const { bin, run, share } = guest('mise');

        // When - it runs
        const [exit, said] = run(script.replace(`day=${day}`, 'day=2026-12-24'));

        // Then - the refusal of mise is what it says, and neither folder nor link is there
        expect(exit).toBe(1);
        expect(said).toContain('trust downgrade');
        expect(share()).toStrictEqual([]);
        expect(existsSync(join(bin, 'qmd'))).toBe(false);
    });

    test('a machine with no mise is told so before anything is written', () => {
        // Given - a machine without it
        const { run, share } = guest('nothing');

        // When - the script runs
        const ran = run(script);

        // Then - one plain sentence, and nothing written
        expect(ran).toStrictEqual([
            1,
            'qmd: mise installs it on Linux and is not there. Add @spwn/mise to the machine, then try again\n',
        ]);
        expect(share()).toStrictEqual([]);
    });

    test('a qmd of the person is left where it is', () => {
        // Given - a program of that name that Spwn did not put there
        const { bin, run, share } = guest('mise');
        writeFileSync(join(bin, 'qmd'), 'mine');

        // When - the script runs
        const [exit, said] = run(script);

        // Then - it is named, and nothing changed
        expect(exit).toBe(1);
        expect(said).toContain('which Spwn leaves');
        expect(readFileSync(join(bin, 'qmd'), 'utf8')).toBe('mine');
        expect(share()).toStrictEqual([]);
    });

    // invariant: the manager of no other plugin moves by this one: the store prefers a script for qmd alone.
    test('qmd alone prefers a script on Linux', () => {
        // Given - every plugin of the store
        const files = readdirSync(store).filter((one) => one.endsWith('.yaml'));

        // Then - one says so
        expect(
            files.filter((one) =>
                /prefer: \{[^}]*linux: script/u.test(readFileSync(join(store, one), 'utf8')),
            ),
        ).toStrictEqual(['qmd.yaml']);
    });
});
