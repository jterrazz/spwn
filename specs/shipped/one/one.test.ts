import { guardAt } from '@spwn/test/guard';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { roleOf } from './__setup__/role.ts';
import type { Role } from './__setup__/role.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const entries: Readonly<Record<Role, string>> = {
    'command line': 'apps/cli/spwn.bin.ts',
    engine: 'apps/engine/engine.bin.ts',
};

// invariant: an entry is started under what keeps it from the sudo of the computer that runs the proof, which the steps
// of root ask by its path.
function withoutSudo(home: string): readonly string[] {
    const guard = guardAt(join(home, 'guard'));
    return guard === undefined
        ? [
              '/usr/bin/sandbox-exec',
              '-p',
              '(version 1)(allow default)(deny process-exec (literal "/usr/bin/sudo"))',
          ]
        : [guard, '--alone'];
}

// value: what an entry run from its sources as a channel answers to words, in a home of its own named `~` in what it
// says, with nothing on its input.
function ran(entry: string, channel: string, words: readonly string[]) {
    const home = mkdtempSync(join(tmpdir(), 's.'));
    try {
        const run = Bun.spawnSync(
            [
                ...withoutSudo(home),
                process.execPath,
                '--define',
                `SPWN_CHANNEL="${channel}"`,
                entry,
                ...words,
            ],
            {
                cwd: tree,
                env: { HOME: home, PATH: '/usr/bin:/bin', TMPDIR: home },
                stdin: 'ignore',
                timeout: 20_000,
            },
        );
        const said = (text: Buffer): string => text.toString().replaceAll(home, '~');
        return { exit: run.exitCode, said: said(run.stdout), wrong: said(run.stderr) };
    } finally {
        rmSync(home, { force: true, recursive: true });
    }
}

const asked: readonly (readonly [string, readonly string[], Role])[] = [
    ['its version', ['--version'], 'command line'],
    ['its version as data', ['--version', '--json'], 'command line'],
    ['a command while Spwn is closed', ['status'], 'command line'],
    ['a command only an open engine answers', ['machines', 'list'], 'command line'],
    ['a word no command has', ['nonsense'], 'command line'],
    ['one word that holds a space', ['nonsense at all'], 'command line'],
    ['a word near a role', ['connect', 'more'], 'command line'],
    ["this Mac's key", ['devices', 'key'], 'command line'],
    ['a role that does not exist', ['internal', 'nonsense'], 'engine'],
    ['a role with no more words', ['internal'], 'engine'],
    ['a role with a word too many', ['internal', 'engine', 'more'], 'engine'],
    ['a pipe with no machine', ['internal', 'pipe'], 'engine'],
    ['the steps of root, with none given', ['internal', 'root-plan'], 'engine'],
    ['the connection of a guest, with nobody at its end', ['connect'], 'engine'],
];

describe('one', () => {
    test.each(
        ['next', 'release'].flatMap((channel) => asked.map((one) => [channel, ...one] as const)),
    )(
        '%s: one program asked %s answers as the program that answers it today',
        async (channel, _what, words, role) => {
            // Given - the words, asked of the entry that answers them today
            const today = ran(entries[role], channel, words);

            // When - the one program is asked them, and the role they name is read
            const one = ran('specs/shipped/one/__setup__/one.bin.ts', channel, words);
            const given = await roleOf(words);

            // Then - it exits the same and says the same, on both streams
            expect(given).toBe(role);
            expect(one).toStrictEqual(today);
        },
        45_000,
    );

    // invariant: the two words both programs answer today, which one program must give to one of them: no word at all
    // serves as the engine from its sources and opens the start page as the command line, and a person asks for the key.
    test('no word, and the words both programs know, are a person asking the command line', async () => {
        // Given - the words both programs answer, and the question sudo hands the program that asks
        const question =
            'Spwn asks the rights of an administrator for this plan alone, to run a step. Password: ';

        // When - the role of each is read
        const roles = await Promise.all([[], ['devices', 'key'], [question]].map(roleOf));

        // Then - a person's go to the command line, and sudo's to the engine
        expect(roles).toStrictEqual(['command line', 'command line', 'engine']);
    });
});
