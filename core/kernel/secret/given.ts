import { ending } from './assigned.ts';
import { marker } from './value.ts';

// value: the name of a secret; NOPASSWD is a word of the rules of sudo.
const name = String.raw`(?!nopasswd)[\w.-]*${ending}`;

// value: a word that names a value rather than being one: a variable, a place to fill in, a path, or stars.
const naming = /^(?:\$\{?\w+\}?|<[^>]*>|\[[^\]]*\]|\*+|(?:~|\.{1,2})?\/\S*)$/u;

// value: the words a sentence goes on with after it names a secret, which are never one.
const spoken = new Set(
    'a absent an and are argument as at be been before by can cannot changed contains denied does empty expects expired failed file flag for from given has have if in incorrect instead invalid is it managers match matches missing must needed needs no none not null of on only option or prompt read rejected required requires set should stdin that the then to too true false undefined unset use value was were when which will with withheld wrong yes'.split(
        ' ',
    ),
);

function secretly(value: string): boolean {
    const word = value.replace(/[.,;:!?)`]+$/u, '');
    return word !== '' && !naming.test(word) && !spoken.has(word.toLowerCase());
}

type Named = { readonly after?: string; readonly named: string; readonly value: string };

function replacing(text: string, pattern: RegExp, sure: (found: Named) => boolean): string {
    let at = 0;
    let kept = '';
    for (const found of text.matchAll(pattern)) {
        const { named = '', value = '' } = found.groups ?? {};
        kept += `${text.slice(at, found.index)}${named}${sure({ named, value }) ? marker : value}`;
        at = found.index + found[0].length;
    }
    return kept + text.slice(at);
}

// invariant: every pattern starts where no letter of a name precedes, so a long run is read once.
// value: `"password": "a value"`, in JSON or YAML, up to the quote that ends it.
const quoted = new RegExp(
    String.raw`(?<named>(?<![\w.-])(?<!unexpected )["']?${name}["']?[ \t]*[:=][ \t]*)(?<value>"(?:[^"\\\r\n]|\\.)+"?|'[^'\r\n]+'?)`,
    'giu',
);
// value: `password: value`, whose sentence may also go on in words.
const told = new RegExp(
    String.raw`(?<named>(?<![\w.-])(?<!unexpected )["']?${name}["']?(?:[ \t]*:[ \t]+|[ \t]+=[ \t]*|=[ \t]+))(?<value>[^\s"'=][^\s"',]*)`,
    'giu',
);
// value: the same alone on its line, as a file of settings writes it: any word there is the value.
const lined = new RegExp(
    String.raw`^(?<named>[ \t]*(?:- )?["']?${name}["']?[ \t]*[:=][ \t]+)(?<value>[^\s"']+)(?=[ \t]*\r?$)`,
    'gimu',
);
// value: `--password value`, and the short options of programs known to take a secret there.
const option = new RegExp(
    String.raw`(?<named>(?<![\w-])--?${name}[ \t]+)(?<value>"[^"\r\n]+"?|'[^'\r\n]+'?|[^\s"'-][^\s"']*)`,
    'giu',
);
const sshpass =
    /(?<named>(?<![\w-])sshpass[ \t]+-p[ \t]*)(?<value>"[^"\r\n]+"?|'[^'\r\n]+'?|[^\s"']+)/gu;
const user =
    /(?<named>(?<![\w-])(?:-u|-U|--user|--proxy-user)[ \t=]*["']?[^\s:"']*:)(?<value>[^\s"']+)/gu;
// value: a short name of a secret given in capitals, `PASS=` and `KEY=`, alone or ending a longer one.
const short =
    /(?<named>(?<![\w.?&-])(?:[A-Z0-9_]*_)?(?:PASS|KEY)=)(?<value>"[^"\r\n]+"?|'[^'\r\n]+'?|[^\s"']+)/gu;

function curled(text: string): string {
    return text
        .split('\n')
        .map((line) => {
            const at = line.search(/(?<![\w-])curl(?![\w-])/u);
            return at === -1
                ? line
                : line.slice(0, at) +
                      replacing(line.slice(at), user, ({ value }) => !naming.test(value));
        })
        .join('\n');
}

// invariant: a value said beside its name is withheld as one assigned to it is. A sentence that only names a secret
// is kept: a word of all small letters after a colon counts as a value only when it is alone on its line.
export function ungiven(text: string): string {
    let kept = replacing(text, quoted, ({ value }) =>
        secretly(value.slice(1).replace(/["']$/u, '')),
    );
    kept = replacing(kept, lined, ({ value }) => secretly(value));
    kept = replacing(
        kept,
        told,
        ({ value }) => secretly(value) && /[^a-z.,;:!?)]/u.test(value.slice(1)),
    );
    kept = replacing(kept, option, ({ value }) => secretly(value));
    kept = replacing(kept, sshpass, ({ value }) => !naming.test(value));
    kept = replacing(kept, short, ({ value }) => !naming.test(value) && !/^\d$/u.test(value));
    return curled(kept);
}
