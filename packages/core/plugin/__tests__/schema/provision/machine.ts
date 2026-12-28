import { deepStrictEqual, equal } from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const name = '@case/clock';
// value: the name of the same plugin in the store that ships inside Spwn, which alone may take a script back.
export const shippedName = '@spwn/clock';
export const pkg = 'https://get.example/Homebrew.pkg';
export const server = '{"mcpServers":{"clock":{"command":"npx","args":["-y","clock-mcp@1.2.3"]}}}';
// value: the script the plugin keeps beside its file for Linux, its last newline included.
export const installer = 'install-clock on-linux\n';
// value: the script that takes back what an installer did.
export const remover = 'remove-clock\n';
export const files = new Map([
    ['clock.txt', 'Time: 09:00\nπ'],
    ['clock.ini', '[clock]\n\tzone = UTC\n'],
    ['settings.json', '{"theme":"light","clock":true}'],
    ['servers.json', server],
    ['scripts/install.sh', 'install-clock anywhere\n'],
    ['scripts/install-linux.sh', installer],
    ['scripts/remove.sh', remover],
]);
export const formula = 'kind: plugin\nsummary: A tool.\napp: {install: {brew: clock}}\n';
export type Ground = {
    readonly arch?: string;
    readonly system?: 'bare macos' | 'linux' | 'macos';
    readonly held?: readonly string[];
    readonly manager?: boolean;
    readonly home?: string;
    readonly mac?: boolean;
    readonly shipped?: boolean;
};

type Actions = readonly (readonly string[])[];
type Installed = {
    readonly steps: Actions;
    readonly admin: Actions;
    readonly notices: readonly string[];
    readonly ran: Actions;
    readonly record: undefined | { readonly names: readonly string[]; readonly source: string };
};
// value: the settings of the plugin on dev: a command of `settings`, and a Machinefile that sets them.
export type Setting = {
    readonly command: (...words: readonly string[]) => Promise<readonly unknown[]>;
    readonly file: (wanted: Readonly<Record<string, string>>) => Promise<readonly string[]>;
};
export type Machine = (
    text: string,
    ground?: Ground,
) => {
    readonly asked: Actions;
    readonly dev: {
        readonly held: ReadonlySet<string>;
        readonly homeFiles: ReadonlyMap<string, null | string>;
    };
    readonly install: () => Promise<Installed>;
    readonly held: (domain: string, key: string) => string;
    readonly judged: (
        read: readonly [string, readonly string[]],
        wanted: string,
    ) => Promise<readonly (readonly [string | undefined, string])[]>;
    readonly setting: () => Promise<Setting>;
    readonly update: (...words: readonly string[]) => Promise<void>;
    readonly prepare: () => Promise<unknown>;
    // value: what a removal by name runs on the machine.
    readonly remove: () => Promise<Actions>;
    readonly refuse: () => Promise<readonly unknown[]>;
    readonly elsewhere: () => void;
    readonly marked: (text: string, ...contents: readonly string[]) => string;
    readonly origin: (text: string, ...contents: readonly string[]) => string;
};
// invariant: only the file placement steps run in a disposable home. Every installer and probe stays on the model.
export async function placed(machine: Machine, text: string): Promise<void> {
    const home = mkdtempSync(join(tmpdir(), 'plugin-files-'));
    const read = (file: string): string => readFileSync(join(home, file), 'utf8');
    const mode = (file: string): number => statSync(join(home, file)).mode % 0o1000;
    try {
        const { dev, install } = machine(text, { held: ['command:clock', 'jq'], home });
        mkdirSync(join(home, '.claude'));
        for (const [file, content] of dev.homeFiles) {
            writeFileSync(join(home, file), content ?? '');
        }
        const { admin, steps } = await install();
        deepStrictEqual(admin, []);
        const included = '.config/spwn-next/included/@case/clock/clock.ini';
        deepStrictEqual(
            steps.map((step) => step[4]),
            ['.config/clock', included, '.gitconfig', '.claude/settings.json'],
        );
        deepStrictEqual([read('.config/clock'), mode('.config/clock')], ['Time: 09:00\nπ', 0o700]);
        deepStrictEqual([read(included), mode(included)], ['[clock]\n\tzone = UTC\n', 0o600]);
        equal(
            read('.gitconfig'),
            `[user]\n\tname = Ada\n# >>> spwn files @case/clock >>>\n[include]\n\tpath = ~/${included}\n# <<< spwn files @case/clock <<<\n`,
        );
        deepStrictEqual(JSON.parse(read('.claude/settings.json')), {
            clock: true,
            theme: 'dark',
        });
    } finally {
        rmSync(home, { force: true, recursive: true });
    }
}
