import {
    bool,
    defaulted,
    Document,
    effect,
    label,
    link,
    list,
    maybe,
    object,
    optional,
    required,
    rule,
} from '../kernel/schema/schema.ts';
import type { Fault, Type } from '../kernel/schema/schema.ts';
import { app } from './app.ts';
import type { App } from './app.ts';
import { check } from './check.ts';
import type { Check } from './check.ts';
import { files, mcp, service, setting, skill } from './contents.ts';
import type { File, Mcp, Server, Service, Setting, Skill } from './contents.ts';
import { defaults } from './defaults.ts';
import type { Default } from './defaults.ts';
import { manager } from './manager.ts';
import type { Manager } from './manager.ts';
import { needs } from './needs.ts';
import type { Needs } from './needs.ts';
import { quoted } from './quote.ts';
import { filled, names, permissions, references } from './words.ts';
import type { Permission } from './words.ts';

export type { App, Install, InstalledIf, Pkg, Script, Scripted } from './app.ts';
export type { Check } from './check.ts';
export type { Manager } from './manager.ts';
export type {
    Cookies,
    File,
    Mcp,
    Secret,
    Server,
    Service,
    Setting,
    Skill,
    Source,
} from './contents.ts';
export type { Default, Kind, Restart } from './defaults.ts';
export type { Permission } from './words.ts';

function written(fault: Fault, what: string): string {
    return `its ${what} ${quoted(fault.text)} is not named in lowercase letters, digits and dashes`;
}

// value: the words the manifest refused with before it was described, kept as they were for the faults they name;
// every other fault is said by the reading.
function sentences(fault: Fault): string {
    switch (`${fault.property()} ${fault.rule}`) {
        case 'summary missing':
        case 'summary empty-text': {
            return 'it has no summary';
        }
        case 'service.entry too-few': {
            return 'its service has no entry: the command the host starts it with';
        }
        case 'service.cookies.domains too-few': {
            return 'the cookies of its service name no domain';
        }
        case 'settings.name does-not-fit': {
            return written(fault, 'setting');
        }
        case 'skills.name does-not-fit': {
            return written(fault, 'skill');
        }
        default: {
            return '';
        }
    }
}

// value: the document of a plugin, its `<name>.yaml`, as the manifest reads it.
export type Manifest = {
    readonly provides?: readonly string[];
    readonly requires?: readonly string[];
    readonly needs?: Needs;
    readonly permissions?: readonly Permission[];
    readonly app?: App;
    readonly manager?: Manager;
    readonly settings?: readonly Setting[];
    readonly checks?: readonly Check[];
    readonly files?: readonly File[];
    readonly defaults?: readonly Default[];
    // value: the bytes of each file `files` names, in their order, read by the Library beside the manifest; no
    // document writes it.
    readonly contents?: readonly Uint8Array[];
    readonly skills?: readonly Skill[];
    readonly mcp?: Mcp;
    // value: the servers the file `mcp.from` names gives, read by the Library beside the manifest (`serversOf`); no
    // document writes it.
    readonly servers?: readonly Server[];
    readonly service?: Service;
    readonly title?: string;
    readonly why?: string;
    readonly summary: string;
    readonly internal: boolean;
};

const settings: Type<readonly Setting[]> = list(setting);
const checks: Type<readonly Check[]> = list(check);
const skills: Type<readonly Skill[]> = list(skill);

const plugin: Type<Manifest> = object(
    'a plugin',
    'The document of a plugin, its `<name>.yaml`: everything a plugin may hold and declare.',
    {
        summary: required(filled, 'One sentence, which the store shows.', label),
        title: optional(filled, 'The name a person reads, when the file name is not it.', label),
        internal: defaulted(
            bool(),
            false,
            'Plumbing: a plugin the others require, which nobody picks from the store.',
            label,
        ),
        why: optional(
            filled,
            'Why the plugins that require it need it, in one sentence: its steps say it, and so does the refusal of a machine nothing can install it on.',
            label,
        ),
        provides: optional(names, 'The commands a machine has once the plugin is on it.', effect),
        requires: optional(
            references,
            "The plugins put on the machine before this one, each by its Library name: `'@spwn/git'` for one that ships with Spwn.",
            link,
        ),
        needs: optional(
            maybe(needs),
            'What it runs on that another plugin gives, as its makers say it. The plan is refused before anything is installed on a machine that has an older Node, and says it where a browser is missing. A Spwn older than a key refuses the plugin.',
            effect,
        ),
        permissions: optional(
            permissions,
            'What its app needs allowed on a Mac before it works. The plan says it, and the install says where in System Settings: macOS lets only a person allow it.',
            effect,
        ),
        app: optional(
            maybe(app),
            'The one app it installs, named once per manager that can install it.',
            effect,
        ),
        manager: optional(
            maybe(manager),
            'The manager it brings: plumbing, never on a shelf, whose keys of `install:` the machine answers to once its app is installed.',
            effect,
        ),
        settings: optional(
            settings,
            'Named values of a machine, which the core sets, reads and takes back.',
            effect,
        ),
        checks: optional(
            checks,
            'States of a machine it reads and never sets, each expected by a Machinefile under `checks:`.',
            effect,
        ),
        files: optional(
            files,
            "Files of its folder put in the home of the machine's user: whole, loaded by a managed block in a file of the owner, or merged into a JSON file of his.",
            effect,
        ),
        defaults: optional(
            defaults,
            "Defaults of macOS it writes in the user's own domains, each value its own, each taken back to what was there before.",
            effect,
        ),
        skills: optional(skills, 'Files read to use what the plugin installs.', effect),
        mcp: optional(
            maybe(mcp),
            "The MCP servers it gives each assistant of the command line on the machine, from a standard `mcpServers` file of its folder, each pinned to one version and written into that assistant's own configuration.",
            effect,
        ),
        service: optional(
            maybe(service),
            'One service of the host shown as an ordinary command; no cookie and no secret is ever put on the machine.',
            effect,
        ),
    },
    rule('holds-something', '', (given) =>
        given.app === undefined &&
        given.mcp === undefined &&
        given.service === undefined &&
        [given.settings, given.checks, given.files, given.defaults, given.skills].every(
            (listed) => (listed ?? []).length === 0,
        )
            ? 'it holds nothing: a plugin is an app, settings, checks, files, defaults, skills, MCP servers, a service, or a mix of them'
            : '',
    ),
    rule('skills-once', 'skills', (given) => {
        const named = (given.skills ?? []).map((one) => one.name);
        const twice = named.find((one, at) => named.indexOf(one) !== at);
        return twice === undefined
            ? ''
            : `it names the skill ${twice} twice: a plugin gives a skill once`;
    }),
    rule('defaults-once', 'defaults', (given) => {
        const named = (given.defaults ?? []).map((one) => `${one.domain} ${one.key}`);
        const twice = named.find((one, at) => named.indexOf(one) !== at);
        return twice === undefined
            ? ''
            : `it writes the default ${twice} twice: a plugin writes a key of a domain once`;
    }),
    rule('checks-once', 'checks', (given) => {
        const named = (given.checks ?? []).map((one) => one.name);
        const twice = named.find((one, at) => named.indexOf(one) !== at);
        return twice === undefined
            ? ''
            : `it names the check ${twice} twice: a plugin gives a check once`;
    }),
    rule('service-provides', 'service', (given) =>
        given.service !== undefined && (given.provides ?? []).length === 0
            ? 'its service is shown as no command: it provides the command a machine has for it'
            : '',
    ),
);

// value: the one description of the manifest: its reading, its refusals, its page, its JSON Schema and the table of
// what it owes are all derived from it.
function described(): Document<Manifest> {
    return new Document({
        address: 'docs/reference/plugin-manifest.md',
        kind: 'plugin',
        root: plugin,
        sentences,
    });
}

export const document: Document<Manifest> = described();
