import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { digestOf, openedOver, started } from './__setup__/fleet.ts';
import { asked, done, edited, followed, refusal, replaced } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

function scripted(name: string): string {
    return `kind: plugin
summary: 'A tool its maker installs by a script.'
app:
    install:
        script:
            - url: https://example.com/${name}.sh
              shell: sh
              installed-if: { path: ~/.${name} }
`;
}

// value: `held` is installed before its script grows, `asked` is not; the Machinefile names the second.
const files = {
    'machinefiles/dev.yaml':
        "kind: machinefile\nsummary: 'A machine with the tool.'\nplugins:\n    - '@fleet/asked'\n",
    'plugins/asked.yaml': scripted('asked'),
    'plugins/held.yaml': scripted('held'),
};

// value: the files under a folder that hold a text, but the sources a person added, which are theirs.
function holding(folder: string, text: string): readonly string[] {
    return readdirSync(folder, { encoding: 'utf8', recursive: true })
        .filter((one) => !one.split('/').includes('sources'))
        .map((one) => join(folder, one))
        .filter((one) => statSync(one, { throwIfNoEntry: false })?.isFile() === true)
        .filter((one) => readFileSync(one).includes(text));
}

describe('scripts', () => {
    // invariant: every command that reads a script its maker serves refuses one past 128 KiB by the same code, and
    // another method of the plugin installs it, as the repair says.
    test('a script past 128 KiB is refused by its own code wherever it is read, and another method of the plugin installs it', async () => {
        // Given - an Ubuntu with one plugin installed by a short script, and a plan of the file it follows
        const { engine, place } = await openedOver('linux');
        await started(place);
        const clone = followed(place, files);
        const body = join(homed(), 'served');
        writeFileSync(body, 'echo short\n');
        const back = replaced(place, 'curl', `cat '${body}'\n`);
        const on = ['--on', 'dev'];
        const installs = (name: string) =>
            asked(place, 'plugins', 'install', name, ...on, '--confirm', name);
        const held = installs('@fleet/held');
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const seen = digestOf(asked(place, 'machinefile', 'plan', ...on).stdout);

        // When - its maker serves one byte past the limit, then the plugin names apt instead
        writeFileSync(body, '#'.repeat(128 * 1024 + 1));
        const update = ['plugins', 'update', '@fleet/held', ...on, '--confirm', '@fleet/held'];
        const refused = {
            apply: asked(place, 'machinefile', 'apply', ...on, '--seen', seen, '--yes'),
            install: installs('@fleet/asked'),
            'plan of the file': asked(place, 'machinefile', 'plan', ...on),
            'plan of the plugin': asked(place, 'plugins', 'plan', '@fleet/asked', ...on),
            update: asked(place, ...update),
        };
        back();
        edited(clone, 'asked', '        apt: asked\n');
        asked(place, 'sources', 'update', 'fleet', '--yes');
        const repaired = [
            asked(place, 'plugins', 'plan', '@fleet/asked', ...on),
            installs('@fleet/asked'),
        ];
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each says the code, under the key of the file when a file asked, and the repair installs
        const [own, key] = ['plugins.script-too-large', 'machinefile.key-refused'];
        expect([refusal(held), ended]).toStrictEqual([done, 0]);
        expect(
            Object.fromEntries(
                Object.entries(refused).map(([does, ran]) => [does, refusal(ran)] as const),
            ),
        ).toStrictEqual({
            apply: [2, key, own],
            install: [2, own, ''],
            'plan of the file': [2, key, own],
            'plan of the plugin': [2, own, ''],
            update: [2, own, ''],
        });
        expect(repaired.map((ran) => refusal(ran))).toStrictEqual([done, done]);
    }, 240_000);

    test('the engine hands curl the address of a script on its input, and no word, answer, log nor journal holds what it hides', async () => {
        // Given - an Ubuntu whose curl writes down its words and what it reads
        const { engine, place } = await openedOver('linux');
        await started(place);
        const planted = ['orchid', 'lantern', 'velvet'].join('-');
        const asks = scripted('asked').replace('asked.sh', () => `asked.sh?k=${planted}`);
        followed(place, { ...files, 'plugins/asked.yaml': asks });
        const [words, read] = ['words', 'read'].map((name) => join(homed(), name));
        const [said, fed] = [words ?? '', read ?? ''];
        const heard = `printf '%s\\n' "$@" >> '${said}'\ncat >> '${fed}'\necho 'echo short'\n`;
        const back = replaced(place, 'curl', heard);

        // When - a plugin that fetches its script is planned, then installed
        const on = ['@fleet/asked', '--on', 'dev'];
        const plan = asked(place, 'plugins', 'plan', ...on);
        const installed = asked(place, 'plugins', 'install', ...on, '--confirm', '@fleet/asked');
        back();
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the address came on its input alone, and nothing the engine says or keeps holds what it hides
        expect([refusal(plan), refusal(installed), ended]).toStrictEqual([done, done, 0]);
        expect(readFileSync(fed, 'utf8')).toContain(
            `url = "https://example.com/asked.sh?k=${planted}"`,
        );
        const told = JSON.stringify([plan, installed]).includes(planted);
        const kept = [place.state, place.data].flatMap((one) => holding(one, planted));
        expect([told, kept]).toStrictEqual([false, []]);
        expect(readFileSync(said, 'utf8')).toMatch(/^(?:(?!example\.com).)*\n-K\n-\n/su);
    }, 240_000);

    // invariant: `tart exec` is a process of this Mac, and the guest's agent keeps the words it is asked: the text of a
    // script, of a file and of a block, and the value of a setting, are in none of them.
    test('no word the engine asks of a guest holds the text of a script, of a file, of a block nor the value of a setting', async () => {
        // Given - an Ubuntu, and a plugin whose script, file and block each hold a text of their own
        const { engine, place, runs } = await openedOver('linux');
        await started(place);
        const planted = ['script', 'file', 'block', 'value'].map((one) =>
            ['orchid', one, 'velvet'].join('-'),
        );
        const [script = '', file = '', block = '', value = ''] = planted;
        followed(place, {
            'plugins/told/files/block': `alias told='${block}'\n`,
            'plugins/told/files/file': `${file}\n`,
            'plugins/told/plugin.yaml': `kind: plugin
summary: 'A tool with a text of each kind.'
app:
    install:
        script:
            - run: echo ${script}
              installed-if: { path: ~/.told }
files:
    - { from: files/file, to: ~/.config/told }
    - { from: files/block, include-in: ~/.zshrc }
`,
        });

        // When - the plugin is installed, then a setting is given its value
        const installed = asked(
            place,
            'plugins',
            'install',
            '@fleet/told',
            '--on',
            'dev',
            '--confirm',
            '@fleet/told',
        );
        const identity = `${value} <ada@example.com>`;
        const set = asked(place, 'settings', 'set', 'git-identity', identity, '--on', 'dev');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - both ended well, and what this Mac ran holds none of the texts
        const ran = readFileSync(runs, 'utf8');
        expect([refusal(installed), refusal(set), ended]).toStrictEqual([done, done, 0]);
        expect(ran).toContain('act=file-place');
        expect(planted.filter((one) => ran.includes(one))).toStrictEqual([]);
    }, 240_000);
});
