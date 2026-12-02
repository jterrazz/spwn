import {
    bool,
    defaulted,
    effect,
    label,
    link,
    list,
    maybe,
    object,
    optional,
    pattern,
    required,
    string,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { distinct, filled, name, some, texts } from './words.ts';

type Held<T> = T extends Type<infer V> ? V : never;

const repository = string(pattern(String.raw`^[\w.-]+/[\w.-]+$`, 'a repository, as `owner/name`'));

const source = object('a source', 'Where a skill is taken from.', {
    repo: required(repository, 'The repository that holds the skill.', link),
});

export const skill = object('a skill', 'A file read to use what the plugin installs.', {
    name: required(name, 'The name it is found by.', label),
    summary: required(filled, 'One sentence, which tells when to read it.', label),
    from: optional(
        maybe(source),
        'Where the skill is taken from, when the plugin does not hold it.',
        link,
    ),
});

const file = object('a file', 'One file a setting puts on a machine.', {
    from: required(filled, 'The file, from the folder of files the store keeps.', effect),
    to: required(filled, 'Where it lands on the machine.', effect),
});

const files = list(file);

export const setting = object(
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

const cookies = object('cookies', 'Which cookies of a browser session sign a service in.', {
    domains: required(some, 'The sites the cookies are read from, each a domain.', effect),
    names: optional(
        texts,
        'The names of the cookies that are kept; none listed is every cookie of the domains.',
        effect,
    ),
});

export const service = object(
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

export type Cookies = Held<typeof cookies>;
export type Service = Held<typeof service>;
export type File = Held<typeof file>;
export type Setting = Held<typeof setting>;
export type Source = Held<typeof source>;
export type Skill = Held<typeof skill>;
