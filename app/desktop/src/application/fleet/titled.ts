// value: the checks the store ships without a title of their own, by the words a person knows them by. A plugin's file
// value: names its check for a program, and every byte of it is held by each machine that has it.
export const TITLES: ReadonlyMap<string, string> = new Map([
    ['browser-ready', 'Browser check'],
    ['claude-auth', 'Claude sign-in'],
    ['compiler-ready', 'Compiler check'],
    ['docker-daemon', 'Docker check'],
    ['duckdb-answers', 'DuckDB check'],
    ['encoder-ready', 'Video encoder check'],
    ['fonts-ready', 'Fonts check'],
    ['github-auth', 'GitHub sign-in'],
    ['hyperframes-doctor', 'HyperFrames check'],
    ['hyperframes-telemetry', 'HyperFrames privacy check'],
    ['jupyter-kernel', 'Notebook check'],
    ['ocr-ready', 'Receipt reader check'],
    ['spreadsheet-ready', 'Spreadsheet check'],
]);

// value: the titles that open on a name, which keeps its capital inside a sentence.
const PROPER =
    /^(?:Claude|Codex|Docker|DuckDB|GitHub|HyperFrames|Homebrew|macOS|Node|Python|Xcode)\b/u;

// value: a check that fails, as a person says it: after the machine it is about, or alone at the start of a sentence.
export function failing(title: string, inside: boolean): string {
    const named = title.endsWith(' check') ? title : `${title} check`;
    const said =
        PROPER.test(named) || /^\S*[A-Z]\S*[A-Z]/u.test(named)
            ? named
            : named.charAt(0).toLowerCase() + named.slice(1);
    return `${inside ? 'the' : 'The'} ${said} fails`;
}

// value: a setting as a person names it; any other is its key, in words.
const SETTINGS: ReadonlyMap<string, string> = new Map([
    ['authorized-key', 'Key allowed to sign in'],
    ['git-identity', 'Name on commits'],
    ['git-signing', 'Signed commits'],
    ['hostname', 'Name on the network'],
    ['never-sleeps', 'Never sleeps'],
    ['timezone', 'Time zone'],
]);

export function settingTitle(name: string): string {
    const words = name.replaceAll('-', ' ');
    return SETTINGS.get(name) ?? words.charAt(0).toUpperCase() + words.slice(1);
}

// value: a setting's title in a list of them: two of one title are told apart by their keys.
export function settingNamed(name: string, among: readonly string[]): string {
    const title = settingTitle(name);
    const shared = among.some((one) => one !== name && settingTitle(one) === title);
    return shared ? `${title} (${name})` : title;
}

const SECRET_NAME = /token|secret|passw|passphrase|credential|(?:api|private|access)-key/iu;
const SECRET_VALUE =
    /PRIVATE KEY|^(?:sk|pk|gh[a-z]|github_pat|glpat|npm|xox[a-z]|AKIA)[-_A-Z0-9]|^(?=.*\d)(?=.*[a-z])[\w+/=.-]{24,}$/iu;

// value: a value nobody should read over a shoulder, by its setting's name or by its own shape.
export const looksSecret = (name: string, value: string): boolean =>
    SECRET_NAME.test(name) || SECRET_VALUE.test(value);
