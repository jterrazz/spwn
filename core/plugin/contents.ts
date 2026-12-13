import {
    arm,
    atLeast,
    bool,
    defaulted,
    effect,
    exactlyOne,
    label,
    link,
    list,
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
    readonly commit: string;
};

// value: a file read to use what the plugin installs.
export type Skill = {
    readonly from?: Source;
    readonly name: string;
    readonly summary: string;
};

// value: a secret a server is started with: the variable of its environment that holds it, and the account of the
// machine whose grant gives it; never a value.
export type Secret = {
    readonly env: string;
    readonly account: string;
};

// value: one MCP server a plugin gives each agent of the machine, pinned to one version: a package started by `npx`
// or `uvx`, or a remote address.
export type Server = {
    readonly name: string;
    readonly summary: string;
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

const source: Type<Source> = object('a source', 'Where a skill is taken from.', {
    repo: required(repository, 'The repository that holds the skill.', link),
    path: required(folder, 'The folder of the repository that holds its `SKILL.md`.', link),
    commit: required(
        commit,
        'The commit the folder is taken at, by its full id: the skill is those very files, and moves only when this line does.',
        link,
    ),
});

export const skill: Type<Skill> = object(
    'a skill',
    'A file read to use what the plugin installs.',
    {
        name: required(name, 'The name it is found by.', label),
        summary: required(filled, 'One sentence, which tells when to read it.', label),
        from: optional(
            maybe(source),
            'Where the skill is taken from, when the plugin does not hold it.',
            link,
        ),
    },
);

const variable: Type<string> = string(
    pattern('^[A-Z][A-Z0-9_]*$', 'a variable of the environment, in capitals, digits and `_`'),
);

const secret: Type<Secret> = object(
    'a secret',
    'A secret a server is started with: named, never written.',
    {
        env: required(
            variable,
            'The variable of its environment the server reads it from.',
            effect,
        ),
        account: required(
            name,
            'The account of the machine whose grant gives it, as `accounts:` of the Machinefile names it.',
            link,
        ),
    },
);

const secrets: Type<readonly Secret[]> = list(secret, atLeast(1));

const way = exactlyOne('way', 'is started from an `npm` or a `uvx` package, or reached at a `url`');

const npmPackage: Type<string> = string(
    pattern(
        String.raw`^(@[a-z0-9][\w.-]*/)?[a-z0-9][\w.-]*@\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$`,
        'a package of npm at its exact version, as `name@1.2.3` or `@scope/name@1.2.3`',
    ),
);

const uvxPackage: Type<string> = string(
    pattern(
        String.raw`^[A-Za-z0-9][\w.-]*@\d+(\.\d+)*([a-z0-9.+-]*)$`,
        'a package of PyPI at its exact version, as `name@1.2.3`',
    ),
);

const address: Type<string> = string(
    pattern(
        String.raw`^https://[^\s/@?#]+(/[^\s]*)?$`,
        'an address over https, with no user before its host',
    ),
);

export const server: Type<Server> = object(
    'a server',
    'One MCP server given to each assistant of the command line on the machine, pinned to one version.',
    {
        name: required(name, 'The name each assistant finds it by.', label),
        summary: required(filled, 'One sentence, which tells what it gives.', label),
        npm: arm(way, npmPackage, 'The package of npm `npx` starts, at its exact version.', link),
        uvx: arm(way, uvxPackage, 'The package of PyPI `uvx` starts, at its exact version.', link),
        url: arm(way, address, 'The address of a remote server, over https.', link),
        args: optional(texts, 'The words given to the package after its name.', effect),
        secrets: optional(
            secrets,
            'The secrets it is started with, each from an account of the machine; a machine without one of them is not given the server.',
            effect,
        ),
    },
    rule('args-started', 'args', (given) =>
        given.url !== undefined && given.args !== undefined
            ? 'a remote server is started by nobody here, so it takes no `args`'
            : '',
    ),
    rule('one-bearer', 'secrets', (given) =>
        given.url !== undefined && (given.secrets ?? []).length > 1
            ? 'a remote server is handed one secret, as its bearer token'
            : '',
    ),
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
