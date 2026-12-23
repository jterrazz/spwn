import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readlinkSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Step } from '../../../../../kernel/step/step.ts';
import { ownPath } from '../../../internal/domain/pathed.ts';
import { mise } from '../../../internal/domain/providers/mise.ts';

const homes: string[] = [];

// value: a mise that keeps its folders in the home, holds one tool, `tool`, which gives the commands `one` and `two`,
// and writes the file Spwn hands it, as mise 2026.12.15 answers on Ubuntu 24.04.
const program = String.raw`#!/bin/sh
shift 2
[ "$1" != --yes ] || shift
case "$1" in
doctor) printf '  "dirs": {\n    "config": "%s/config",\n    "shims": "%s/shims"\n  }\n' "$HOME" "$HOME" ;;
bin-paths) [ ! -e "$HOME/old" ] || exit 2; [ -e "$HOME/shims/one" ] && printf 'one\ntwo\n' ;;
use) mkdir -p "$HOME/shims" "$HOME/config/conf.d"; for n in one two; do printf '#!/bin/sh\necho "$0"\n' >"$HOME/shims/$n"; chmod 755 "$HOME/shims/$n"; done
    printf '[tools]\ntool = "%s"\n' "$(echo "$4" | sed "s/.*@//")" >"$3" ;;
unuse) [ -e "$HOME/asked" ] || rm -f "$HOME/shims/one" "$HOME/shims/two" ;;
esac
`;

// value: a home with that mise, and what runs a step of Spwn in it and says what each command of the tool is there.
function ground() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-links-'));
    homes.push(home);
    const bin = join(home, 'bin');
    const folder = join(home, '.local/bin');
    mkdirSync(bin);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(bin, 'mise'), program);
    chmodSync(join(bin, 'mise'), 0o755);
    const run = (words: readonly string[]) => {
        const env = { HOME: home, PATH: `${bin}:/usr/bin:/bin` };
        const done = Bun.spawnSync([...words], { cwd: '/', env });
        return { exit: done.exitCode, output: done.stdout.toString() };
    };
    const carry = (step: Step | undefined) => run(step?.run() ?? ['false']).exit;
    const at = (name: string) => {
        try {
            return readlinkSync(join(folder, name)).replace(home, '~');
        } catch {
            return existsSync(join(folder, name)) ? 'his file' : 'nothing';
        }
    };
    return { at, carry, folder, home, run };
}

const asked = { pkg: 'tool', plugin: '@fleet/tool', version: '1.0.0' };
const installs = mise.install?.(asked);
const removes = mise.remove?.(['tool'], asked.plugin)[0];
const releases = mise.release?.('tool', asked.plugin);

describe('links', () => {
    afterEach(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test('each command of a tool has a link to its shim, which a removal takes back', () => {
        // Given - a machine whose mise holds nothing
        const { at, carry } = ground();

        // When - a tool is installed, then removed
        const exit = carry(installs);
        const linked = [at('one'), at('two')];
        const removed = carry(removes);

        // Then - both commands were in the folder shells look in, and neither is left
        expect([exit, linked]).toStrictEqual([0, ['~/shims/one', '~/shims/two']]);
        expect([removed, at('one'), at('two')]).toStrictEqual([0, 'nothing', 'nothing']);
    });

    test('a name already taken stays the person’s, before and after a removal', () => {
        // Given - a file of the person's by the name of one command, and a link of theirs by the other
        const { at, carry, folder } = ground();
        writeFileSync(join(folder, 'one'), 'mine');
        symlinkSync('/nowhere', join(folder, 'two'));

        // When - the tool is installed, then removed
        const exits = [carry(installs), carry(removes)];

        // Then - both are as they were
        expect([exits, at('one'), at('two')]).toStrictEqual([[0, 0], 'his file', '/nowhere']);
    });

    test('an update adds what is missing and keeps what is there', () => {
        // Given - a tool whose second command lost its link
        const { at, carry, folder } = ground();
        carry(installs);
        rmSync(join(folder, 'two'));

        // When - it is updated
        const exit = carry(mise.update?.({ ...asked, version: '2.0.0' }));

        // Then - both commands are linked
        expect([exit, at('one'), at('two')]).toStrictEqual([0, '~/shims/one', '~/shims/two']);
    });

    test('a tool left on the machine keeps the links that still start it', () => {
        // Given - a tool another file of mise asks for
        const { at, carry, home } = ground();
        carry(installs);
        writeFileSync(join(home, 'asked'), '');

        // When - Spwn stops pinning it
        const exit = carry(releases);

        // Then - its commands are still found
        expect([exit, at('one'), at('two')]).toStrictEqual([0, '~/shims/one', '~/shims/two']);
    });

    test('a tool with no link is seen, and one step links it without installing it', () => {
        // Given - a tool from before the links, and a file by a name a new tool gives
        const { at, carry, folder, run } = ground();
        carry(installs);
        rmSync(join(folder, 'one'));
        rmSync(join(folder, 'two'));
        writeFileSync(join(folder, 'new'), 'mine');
        const words = mise.links?.asks(['tool@1'], ['new', 'other']) ?? [];

        // When - Spwn looks, puts the links, and looks again
        const before = run(words);
        const exit = carry(mise.links?.put('tool@1', asked.plugin));
        const after = run(words);

        // Then - the tool was missing its links and is not any more; the name taken is said both times
        expect([before, after]).toStrictEqual([
            { exit: 0, output: 'taken new\nmissing tool\n' },
            { exit: 0, output: 'taken new\n' },
        ]);
        expect([exit, at('one'), at('two')]).toStrictEqual([0, '~/shims/one', '~/shims/two']);
    });

    // invariant: a tool a person has by mise, a Bun or a Git, is theirs and the managers' to run, never a step of Spwn's
    // own, whose path holds no folder of the home.
    test('a linked command is found by the path of the machine, and by no script of Spwn', () => {
        // Given - a tool installed by mise
        const { carry, home, run } = ground();
        carry(installs);
        const finding = 'command -v one || echo nothing';

        // When - its command is looked for with the machine's folders, then after the first line of Spwn's own scripts
        const machine = `PATH="$HOME/.local/bin:$PATH"; ${finding}`;
        const found = [machine, `PATH="$HOME/.local/bin:$PATH"; ${ownPath}; ${finding}`].map(
            (line) => run(['/bin/sh', '-c', line]).output,
        );

        // Then - the machine has it, and Spwn's script does not
        expect(found).toStrictEqual([`${join(home, '.local/bin/one')}\n`, 'nothing\n']);
    });

    test('a mise too old to name its commands installs the tool all the same', () => {
        // Given - a mise that does not know the question
        const { at, carry, home } = ground();
        writeFileSync(join(home, 'old'), '');

        // When - a tool is installed
        const exit = carry(installs);

        // Then - the install ends well, with no link
        expect([exit, at('one')]).toStrictEqual([0, 'nothing']);
    });
});
