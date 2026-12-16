import {
    arm,
    bool,
    defaulted,
    effect,
    exactlyOne,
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

// value: one file of a plugin's folder and where it lands in the home of the machine's user, one way of three
// (ADR-024, the repo design v7's K4): whole at `to`; loaded from one of the owner's files by a managed block Spwn keeps
// there, `include-in`; or merged into a JSON file of his, `merge-into`. A whole file may say its mode.
export type File = {
    readonly from: string;
    readonly to?: string;
    readonly 'include-in'?: string;
    readonly 'merge-into'?: string;
    readonly mode?: string;
};

// value: a named value of a machine, which the core sets, reads and takes back.
export type Setting = {
    readonly values?: readonly string[];
    readonly name: string;
    readonly summary: string;
    readonly effect: boolean;
    readonly sudo?: boolean;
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

const lands = exactlyOne(
    'lands',
    'lands whole at `to`, is loaded from a file of the owner by `include-in`, or is merged into a JSON file of his by `merge-into`',
);

const mode: Type<string> = string(
    pattern(
        '^0[67][045][045]$',
        'a mode in four octal digits its owner reads and writes and nobody else writes, as `0644` or `0755`',
    ),
);

const file: Type<File> = object(
    'a file',
    "One file of the plugin's folder, and where it lands in the home of the machine's user.",
    {
        from: required(filled, "The file, by its path inside the plugin's folder.", effect),
        to: arm(lands, filled, 'Where it lands whole, by a path from `~/`.', effect),
        'include-in': arm(
            lands,
            filled,
            'The file of the owner that loads it, by one line Spwn generates between its two markers: `~/.zshrc`, `~/.zprofile`, `~/.gitconfig` or `~/.ssh/config`, and no other.',
            effect,
        ),
        'merge-into': arm(
            lands,
            filled,
            'The JSON file of the owner it is merged into, by a path from `~/`.',
            effect,
        ),
        mode: optional(
            mode,
            'The mode a file that lands whole takes; `0644` when it says none.',
            effect,
        ),
    },
    rule('mode-of-a-whole-file', 'mode', (given) =>
        given.mode !== undefined && given.to === undefined
            ? 'it says a `mode` and lands at no `to`: only a file that lands whole takes a mode'
            : '',
    ),
);

export const files: Type<readonly File[]> = list(file);

export const setting: Type<Setting> = object(
    'a setting',
    'A named value of a machine, which the core sets, reads and takes back.',
    {
        name: required(name, 'The name a person sets it by.', label),
        summary: required(filled, 'One sentence.', label),
        values: optional(distinct, 'The values it takes; none listed is any text.', effect),
        effect: defaulted(
            bool(),
            false,
            'Whether setting it needs a procedure: the `effect.ts` of the folder, which answers an `Effect` named after the setting.',
            effect,
        ),
        sudo: optional(
            bool(),
            'Whether its procedure runs as an administrator, said where the owner reads the plugin: each step of its effect an admin step a Machinefile plan names before the one authorization, by day. Its effect says the same, and the two are held equal.',
            label,
        ),
    },
    rule('administrator-needs-an-effect', 'name', (given) =>
        given.sudo === true && !given.effect
            ? 'it runs as an administrator, and only a setting with an effect runs a step: say `effect: true`'
            : '',
    ),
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
