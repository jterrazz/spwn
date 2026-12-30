// value: the checks the store ships without a title of their own, by the words a person knows them by. A plugin's file
// value: names its check for a program, and every byte of it is held by each machine that has it.
export const TITLES: ReadonlyMap<string, string> = new Map([
    ['analysis-ready', 'Build comparison'],
    ['browser-ready', 'Browser check'],
    ['claude-auth', 'Claude sign-in'],
    ['compiler-ready', 'Compiler check'],
    ['docker-daemon', 'Docker check'],
    ['duckdb-answers', 'DuckDB check'],
    ['encoder-ready', 'Video encoder check'],
    ['fonts-ready', 'Fonts check'],
    ['formats-ready', 'File readers'],
    ['github-auth', 'GitHub sign-in'],
    ['hyperframes-doctor', 'HyperFrames check'],
    ['hyperframes-telemetry', 'HyperFrames privacy check'],
    ['jupyter-kernel', 'Notebook check'],
    ['ocr-ready', 'Receipt reader check'],
    ['providers-ready', 'REA integrations'],
    ['rea-ready', 'REA release and manual'],
    ['rea-skill-ready', 'REA skill and references'],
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

// value: a name that says its value is private; a pin or a pass that is a version or a way through is neither.
const SECRET_NAME =
    /token|secret|passw|passphrase|passcode|credential|(?:api|private|access)-key|(?:^|[-_.])(?:pass|pin|psk|pwd)(?:$|[-_.](?!(?:versions?|through)$))/iu;
const PATH = /^(?:~|\.{1,2})\/|^\/[a-z][\w.-]*\/[\w.]/iu;

// value: a secret as its issuer writes it, its case included: a key block, a known prefix, a web address that carries
// value: a password.
const ISSUED =
    /PRIVATE KEY|^sk-[\w-]{16}|^[prs]k_(?:live|test)_|^gh[oprsu]_|^github_pat_|^glpat-|^npm_|^xox[a-z]-|^tskey-|^A[KS]IA[\dA-Z]{12}|^eyJ[\w-]+\.|:\/\/[^\s/:@]*:[^\s/@]+@/u;

// value: a secret by its shape: one long run of letters and digits mixed, or of letters alone longer than a word, which
// value: no words joined by dashes make, or a padded base64 string.
const SHAPED =
    /^(?=[\w+=.-]{24,}$)(?:.*?(?=[a-z]*\d)(?=\d*[a-z])[a-z\d+]{16}|.*?[a-z]{24})|^(?=.*\d)[\w+/-]{22,}={1,2}$/iu;

// value: a key whose alphabet holds a slash, told from folders by its capitals inside words; and a password that mixes
// value: all four kinds of signs, which an address of mail is not.
const MIXED = /^(?=.*\d)(?=.*[a-z][A-Z].*[a-z][A-Z])[\w+/=-]{24,}$/u;
const PASSWORD =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!#$%^&*?@])(?!.+@[\w-]+(?:\.[\w-]+)+$)[^\s/:]{8,64}$/u;

// value: the name Git gives a commit is public, and is written as a key may be: the setting's own name tells them apart.
const COMMIT = /^[\da-f]{40}$/u;
const COMMIT_NAME = /(?:^|[-_.])(?:commit|revision|sha|digest|checksum)(?:$|[-_.])/iu;

const isShaped = (name: string, value: string): boolean =>
    !(COMMIT_NAME.test(name) && COMMIT.test(value)) &&
    [SHAPED, MIXED, PASSWORD].some((shape) => shape.test(value));

// invariant: no setting declares itself private, so this is a guess, and it errs to hide. A path never is a secret.
export const looksSecret = (name: string, value: string): boolean =>
    !PATH.test(value) && (SECRET_NAME.test(name) || ISSUED.test(value) || isShaped(name, value));
