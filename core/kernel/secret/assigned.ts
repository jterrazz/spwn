import { marker } from './value.ts';

const words = ['password', 'passwd', 'passphrase', 'secret', 'credential'].join('|');
const keys = [
    'access',
    'account',
    'api',
    'auth',
    'client',
    'encryption',
    'master',
    'private',
    'secret',
    'session',
    'signing',
].join('|');

// value: a name whose value is a secret: it ends with one of the words, a token, a named key, or a `pwd` after a
// separator, since `PWD` alone is the folder a shell is in.
export const ending = String.raw`(?:(?:${words})s?|token|(?:${keys})[_.-]?keys?|key_base|[_.-]pwd)`;
const secret = String.raw`[\w.-]*${ending}`;

// invariant: each pattern starts where no letter of a name precedes, so a long run is read once.
// value: a line of a dumped environment, whose value runs to the end of the line, spaces included.
const dumped = new RegExp(
    String.raw`^(?<named>[ \t]*(?:export |declare -x )?[A-Z0-9_]*${ending.toUpperCase()}=)(?=[^\s"'])[^\r\n]+`,
    'gmu',
);
const assigned = new RegExp(
    String.raw`(?<named>(?<![\w.?&-])${secret}=)(?:"[^"\r\n]+"?|'[^'\r\n]+'?|[^\s"']+)`,
    'giu',
);
const cookie =
    /(?<named>(?<![\w-])(?:set-)?cookie["']?[\t ]*:[\t ]*["']?)(?=[^\s=:;,"']+=)[^\r\n"']+/giu;
const keyed =
    /(?<named>(?<![\w-])(?:x-[\w-]*(?:key|token|secret|password|signature)|private-token|api-key)["']?[\t ]*:[\t ]*["']?)[^\s"',]+/giu;

function valueOf(...found: unknown[]): string {
    const groups = found.at(-1);
    const name =
        typeof groups === 'object' && groups !== null && 'named' in groups ? groups.named : '';
    return `${typeof name === 'string' ? name : ''}${marker}`;
}

// invariant: a value is withheld for the name it is given to, `PASSWORD=`, `--token=`, `Cookie:` or `X-Api-Key:`,
// whatever its own shape; a name with no value is shown, and so is a sentence that holds the word.
export function unassigned(text: string): string {
    let kept = text;
    for (const pattern of [dumped, assigned, cookie, keyed]) {
        kept = kept.replaceAll(pattern, valueOf);
    }
    return kept;
}
