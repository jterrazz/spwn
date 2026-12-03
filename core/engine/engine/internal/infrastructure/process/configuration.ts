import { held } from '../../../../../kernel/failure/failure.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import type { Plain } from '../../../../../kernel/schema/schema.ts';
import { noFile } from '../../../../system/contract/errors.ts';
import type { Files } from '../../../../system/contract/files.ts';
import type { Configuration, Sections } from '../../application/gateway/configuration.ts';

// value: the file of the configuration, at the root of the project.
export const file = 'configuration.yaml';

// value: the most bytes the file of the configuration is read at.
const mostFile = 1_048_576;

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function isMap(value: Plain): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

// value: one value of a key as written: a scalar is its text, and nothing written is empty.
function scalar(value: Plain, at: string): string {
    if (value === null) {
        return '';
    }
    if (typeof value === 'object') {
        throw new TypeError(`${at} holds a list or a map, where a key holds a value`);
    }
    return String(value);
}

// value: the sections a document holds: a map of sections, each a map of keys.
function sectionsOf(document: Plain): Sections {
    if (document === null) {
        return new Map();
    }
    if (!isMap(document)) {
        throw new TypeError('it is not a map of sections');
    }
    const sections = new Map<string, ReadonlyMap<string, string>>();
    for (const [name, keys] of document) {
        if (keys !== null && !isMap(keys)) {
            throw new TypeError(`the section ${name} is not a map of keys`);
        }
        const values = new Map<string, string>();
        for (const [key, value] of keys ?? new Map<string, Plain>()) {
            values.set(key, scalar(value, `${name}.${key}`));
        }
        sections.set(name, values);
    }
    return sections;
}

// invariant: the configuration as this process finds it is the file of its project, read through the door of its
// files, and nothing of its environment: a file that is not there is no section, and one that is not sections of keys
// is refused whole.
export function fileConfiguration(files: Files): Configuration {
    return {
        file: async (context) => {
            let bytes: Uint8Array;
            try {
                ({ bytes } = await files.read(context, file, mostFile));
            } catch (error) {
                if (held(error)?.mode.code === noFile.code) {
                    return new Map();
                }
                throw error;
            }
            try {
                return sectionsOf(plain(bytes));
            } catch (error) {
                throw new Error(`${file} is not sections of keys: ${wordsOf(error)}`, {
                    cause: error,
                });
            }
        },
    };
}
