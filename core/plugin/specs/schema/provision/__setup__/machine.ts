import { deepStrictEqual, equal } from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const name = '@case/clock';
export const pkg = 'https://get.example/Homebrew.pkg';
export const server = '{"mcpServers":{"clock":{"command":"npx","args":["-y","clock-mcp@1.2.3"]}}}';
export const files = new Map([
    ['clock.txt', 'Time: 09:00\nπ'],
    ['clock.ini', '[clock]\n\tzone = UTC\n'],
    ['settings.json', '{"theme":"light","clock":true}'],
    ['servers.json', server],
]);
export const formula = 'kind: plugin\nsummary: A tool.\napp: {install: {brew: clock}}\n';
export type Ground = {
    readonly system?: 'bare macos' | 'linux' | 'macos';
    readonly held?: readonly string[];
    readonly manager?: boolean;
    readonly home?: string;
};

type Actions = readonly (readonly string[])[];
type Installed = {
    readonly steps: Actions;
    readonly admin: Actions;
    readonly ran: Actions;
    readonly record: undefined | { readonly names: readonly string[]; readonly source: string };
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
    readonly update: () => Promise<void>;
    readonly prepare: () => Promise<unknown>;
    readonly refuse: () => Promise<readonly unknown[]>;
    readonly elsewhere: () => void;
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
        deepStrictEqual(JSON.parse(read('.claude/settings.json')), { clock: true, theme: 'dark' });
    } finally {
        rmSync(home, { force: true, recursive: true });
    }
}
