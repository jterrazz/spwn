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
import { service, setting, skill } from './contents.ts';
import type { Service, Setting, Skill } from './contents.ts';
import { quoted } from './quote.ts';
import { retired } from './retired.ts';
import { filled, names, permissions, references } from './words.ts';

export { root } from './app.ts';
export type { App, Method, Script } from './app.ts';
export type { Cookies, File, Service, Setting, Skill, Source } from './contents.ts';

function listed(words: readonly string[]): string {
    return `[${words.join(' ')}]`;
}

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
        case 'app.methods too-few': {
            return 'its app has no method';
        }
        case 'app.installs no-word': {
            return `its app installs ${quoted(fault.text)}, which is no way of a method: ${listed(fault.words)}`;
        }
        case 'app.methods none.system':
        case 'app.methods two.system': {
            return `the method ${String(fault.item())} of its app names one system, by \`os\` or by \`family\``;
        }
        case 'app.methods none.way':
        case 'app.methods two.way': {
            return `the method ${String(fault.item())} of its app has the ways ${listed(fault.has)}, and a method has exactly one of ${listed(fault.arms)}`;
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
    readonly permissions?: readonly ('accessibility' | 'full-disk-access' | 'screen-recording')[];
    readonly app?: App;
    readonly settings?: readonly Setting[];
    readonly skills?: readonly Skill[];
    readonly service?: Service;
    readonly summary: string;
    readonly internal: boolean;
};

const settings: Type<readonly Setting[]> = list(setting);
const skills: Type<readonly Skill[]> = list(skill);

const plugin: Type<Manifest> = object(
    'a plugin',
    'The document of a plugin, its `<name>.yaml`: everything a plugin may hold and declare.',
    {
        summary: required(filled, 'One sentence, which the store shows.', label),
        internal: defaulted(
            bool(),
            false,
            'Plumbing: a plugin the others require, which nobody picks from the store.',
            label,
        ),
        provides: optional(names, 'The commands a machine has once the plugin is on it.', effect),
        requires: optional(
            references,
            "The plugins put on the machine before this one, each by its Library name: `'@spwn/git'` for one that ships with Spwn.",
            link,
        ),
        permissions: optional(
            permissions,
            'What the plugin needs granted in the machine, asked for when it is installed.',
            effect,
        ),
        app: optional(
            maybe(app),
            'The one app it installs, with the method that installs it on each system.',
            effect,
        ),
        settings: optional(
            settings,
            'Named values of a machine, which the core sets, reads and takes back.',
            effect,
        ),
        skills: optional(skills, 'Files read to use what the plugin installs.', effect),
        service: optional(
            maybe(service),
            'One service of the host shown as an ordinary command; no cookie and no secret is ever put on the machine.',
            effect,
        ),
    },
    rule('holds-something', '', (given) =>
        given.app === undefined &&
        (given.settings ?? []).length === 0 &&
        (given.skills ?? []).length === 0 &&
        given.service === undefined
            ? 'it holds nothing: a plugin is an app, settings, skills, a service, or a mix of them'
            : '',
    ),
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
        retired,
        root: plugin,
        sentences,
    });
}

export const document: Document<Manifest> = described();
