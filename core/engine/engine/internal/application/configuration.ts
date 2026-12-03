import { resolve } from '../../../../kernel/configuration/configuration.ts';
import type { Section, Values } from '../../../../kernel/configuration/configuration.ts';
import { refused } from '../../../host/host.ts';
import type { Configuration } from '../../contract/configuration.ts';
import type { Sections } from './gateway/configuration.ts';

// value: the configuration of the program resolved once: every section in the order the program lists them, and the
// values of each, by the name of its section.
export type Resolved = {
    readonly sections: readonly Section[];
    readonly values: (section: string) => Values;
};

// invariant: resolved once, from the defaults and the one file, never the environment; each name is declared once and
// its values handed by that name alone, so no unit reads a key of another's.
export function resolved(sections: readonly Section[], file: Sections | undefined): Resolved {
    const twice = sections.find(
        (one, at) => sections.findIndex((other) => other.name === one.name) !== at,
    );
    if (twice !== undefined) {
        throw refused.of(`the section ${twice.name} of the configuration is declared twice`);
    }
    const read = resolve(sections, file === undefined ? {} : { file });
    return { sections, values: (section) => read.get(section) ?? new Map() };
}

// value: the configuration as anything outside the program may read it: a secret says that it is set, never what it
// is, and no key says a variable, since the engine reads none.
export function shown(configuration: Resolved): Configuration {
    return {
        sections: configuration.sections.map((section) => {
            const values = section.shown(configuration.values(section.name));
            return {
                name: section.name,
                summary: section.summary,
                keys: section.keys.map((key) => ({
                    name: key.name,
                    kind: key.kind,
                    value: values.get(key.name) ?? '',
                    variable: '',
                    secret: key.secret,
                    summary: key.summary,
                })),
            };
        }),
    };
}
