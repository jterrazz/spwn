import {
    bool,
    defaulted,
    effect,
    label,
    link,
    list,
    map,
    maybe,
    object,
    optional,
    pattern,
    required,
    rule,
    string,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { distinct, filled, name, some, texts } from './words.ts';

// value: a state of a machine a plugin reads and never sets: the name a Machinefile expects it by under `checks:`, the
// words the machine runs to read it, one program and never a shell, each value it answers with the text the read
// prints when it holds, and the sentence that says how a person brings it back. One that names no read is read by the
// read this build holds under its name, which no file replaces.
export type Check = {
    readonly name: string;
    readonly summary: string;
    readonly read?: readonly string[];
    readonly values?: Readonly<Record<string, string>>;
    readonly fix: string;
};

// value: where a skill is taken from: a folder of a repository, as `owner/name`, at one commit, by its full id.
export type Source = {
    readonly repo: string;
    readonly path: string;
    readonly ref: string;
};

// value: a file read to use what the plugin installs, taken from a folder of a repository at one commit when it names
// one.
export type Skill = {
    readonly name: string;
    readonly summary: string;
    readonly repo?: string;
    readonly path?: string;
    readonly ref?: string;
};

// value: where a skill is taken from, none for a skill that names no repository.
export function sourceOf(skill: Skill): Source | undefined {
    const { path, ref, repo } = skill;
    return path === undefined || ref === undefined || repo === undefined
        ? undefined
        : { path, ref, repo };
}

// value: the MCP servers of a plugin, as its file names them: the `mcpServers` file of its folder they are read from,
// and the account of the machine each variable that file names is given by.
export type Mcp = {
    readonly from: string;
    readonly accounts?: Readonly<Record<string, string>>;
};

// value: a secret a server is started with: the variable of its environment that holds it, and the account of the
// machine whose grant gives it; never a value.
export type Secret = {
    readonly env: string;
    readonly account: string;
};

// value: one MCP server a plugin gives each agent of the machine, as its `mcpServers` file gives it, pinned to one
// version: a package started by `npx` or `uvx`, or a remote address.
export type Server = {
    readonly name: string;
    readonly npm?: string;
    readonly uvx?: string;
    readonly url?: string;
    readonly args?: readonly string[];
    readonly secrets?: readonly Secret[];
};

// value: one file a setting puts on a machine.
export type File = {
    readonly from: string;
    readonly to: string;
};

// value: a named value of a machine, which the core sets, reads and takes back.
export type Setting = {
    readonly values?: readonly string[];
    readonly files?: readonly File[];
    readonly name: string;
    readonly summary: string;
    readonly effect: boolean;
};

// value: which cookies of a browser session sign a service in.
export type Cookies = {
    readonly names?: readonly string[];
    readonly domains: readonly string[];
};

// value: one service of the host a plugin shows on a machine as an ordinary command.
export type Service = {
    readonly cookies?: Cookies;
    readonly entry: readonly string[];
};

const repository: Type<string> = string(
    pattern(String.raw`^[\w.-]+/[\w.-]+$`, 'a repository, as `owner/name`'),
);

const folder: Type<string> = string(
    pattern(
        String.raw`^[\w.-]+(/[\w.-]+)*$`,
        'a folder of the repository, from its root, as `skills/<name>`',
    ),
);

const commit: Type<string> = string(
    pattern('^[0-9a-f]{40}$', 'the full id of a commit, 40 hexadecimal digits'),
);

export const skill: Type<Skill> = object(
    'a skill',
    'A file read to use what the plugin installs.',
    {
        name: required(name, 'The name it is found by.', label),
        summary: required(filled, 'One sentence, which tells when to read it.', label),
        repo: optional(repository, 'The repository that holds the skill.', link),
        path: optional(folder, 'The folder of the repository that holds its `SKILL.md`.', link),
        ref: optional(
            commit,
            'The commit the folder is taken at, by its full id: the skill is those very files, and moves only when this line does.',
            link,
        ),
    },
    rule('one-source', 'repo', (given) => {
        const named = [given.repo, given.path, given.ref].filter((one) => one !== undefined);
        return named.length === 0 || named.length === 3
            ? ''
            : 'a skill taken from a repository names its `repo`, its `path` and its `ref` together';
    }),
);

const variable: Type<string> = string(
    pattern('^[A-Z][A-Z0-9_]*$', 'a variable of the environment, in capitals, digits and `_`'),
);

export const mcp: Type<Mcp> = object(
    'MCP servers',
    'The MCP servers a plugin gives each assistant of the command line, read from a standard `mcpServers` file of its folder.',
    {
        from: required(
            filled,
            `The \`mcpServers\` file of the plugin's folder, as Claude Code reads one: each server pinned to one version, each secret a \`\${VAR}\`.`,
            effect,
        ),
        accounts: optional(
            map(variable, name),
            `The account of the machine each \`\${VAR}\` of the file is given by, as \`accounts:\` of the Machinefile names it.`,
            link,
        ),
    },
);

const file: Type<File> = object('a file', 'One file a setting puts on a machine.', {
    from: required(filled, 'The file, from the folder of files the store keeps.', effect),
    to: required(filled, 'Where it lands on the machine.', effect),
});

const files: Type<readonly File[]> = list(file);

export const setting: Type<Setting> = object(
    'a setting',
    'A named value of a machine, which the core sets, reads and takes back.',
    {
        name: required(name, 'The name a person sets it by.', label),
        summary: required(filled, 'One sentence.', label),
        values: optional(distinct, 'The values it takes; none listed is any text.', effect),
        files: optional(files, 'The files setting it puts on the machine.', effect),
        effect: defaulted(
            bool(),
            false,
            'Whether setting it needs a procedure: the `effect.go` of the folder, which answers an `Effect` named after the setting.',
            effect,
        ),
    },
);

// invariant: the first word of a check's `read` is the tool it reads by. A shell, an interpreter, and a program whose
// work is to run another (as root, as another account, under another environment, for each line it is fed) are each
// refused by their name, at any path and any version, since what they run is any words at all. The list names what
// is refused and proves nothing of the rest: whose `read` runs at all is the reader's rule, not this one's.
const runsOthers =
    /^(?:(?:ba|z|da|k|c|tc|fi|a)?sh|sudo|doas|su|env|exec|eval|command|nohup|nice|time|timeout|xargs|busybox|osascript|(?:python|pypy|perl|ruby|node|nodejs|bun|bunx|npx|deno|php|lua|tclsh|awk|gawk)[0-9.]*)$/u;

export const check: Type<Check> = object(
    'a check',
    'A state of a machine the plugin reads and never sets, which a Machinefile expects a value of under `checks:`.',
    {
        name: required(name, 'The name a Machinefile expects it by.', label),
        summary: required(filled, 'One sentence, which says what is read.', label),
        read: optional(
            some,
            'The words the machine runs to read it, as the user: one program and its arguments, never a shell, an interpreter or a program that runs another. Only a plugin of the store Spwn carries names them, and none for a check this build reads by its name.',
            effect,
        ),
        values: optional(
            map(filled, filled),
            'Each value it answers, with the text the read prints when that value holds; the first written whose text is printed is the value read.',
            effect,
        ),
        fix: required(filled, 'One sentence, which says how a person brings it back.', label),
    },
    rule('read-with-values', 'read', (given) =>
        (given.read === undefined) === (given.values === undefined)
            ? ''
            : 'a check names its `read` and its `values` together: the words it runs, and the text each value is read by',
    ),
    rule('read-is-a-program', 'read', (given) => {
        const [first = ''] = given.read ?? [];
        const program = first.slice(first.lastIndexOf('/') + 1);
        return runsOthers.test(program)
            ? `a check's \`read\` begins with the program it reads by, never \`${program}\`: a shell, an interpreter or a program that runs another, as root or not, runs any words, and a read runs one tool as the user`
            : '';
    }),
);

const cookies: Type<Cookies> = object(
    'cookies',
    'Which cookies of a browser session sign a service in.',
    {
        domains: required(some, 'The sites the cookies are read from, each a domain.', effect),
        names: optional(
            texts,
            'The names of the cookies that are kept; none listed is every cookie of the domains.',
            effect,
        ),
    },
);

export const service: Type<Service> = object(
    'a service',
    'One service of the host a plugin shows on a machine as an ordinary command.',
    {
        entry: required(
            some,
            'The command line the host starts the service with, which then answers calls over MCP.',
            effect,
        ),
        cookies: optional(
            maybe(cookies),
            'The cookies of a browser session the host keeps for the service; absent for a service that needs none.',
            effect,
        ),
    },
);
