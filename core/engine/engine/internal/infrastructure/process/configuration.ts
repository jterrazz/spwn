import { held } from '../../../../../kernel/failure/failure.ts';
import { quoted } from '../../../../../kernel/page/fields.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import type { Plain } from '../../../../../kernel/schema/schema.ts';
import { noFile } from '../../../../system/contract/errors.ts';
import type { Files, Read } from '../../../../system/contract/files.ts';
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

// value: the sections a document holds: a map of sections, each a map of keys; a refusal quotes the names it says, so
// no escape and no end of line the file holds reaches what tells it.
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
            throw new TypeError(`the section ${quoted(name)} is not a map of keys`);
        }
        const values = new Map<string, string>();
        for (const [key, value] of keys ?? new Map<string, Plain>()) {
            values.set(key, scalar(value, `${quoted(name)}.${quoted(key)}`));
        }
        sections.set(name, values);
    }
    return sections;
}

// invariant: the configuration as this process finds it is the file of its project, read through the door of its
// files, and nothing of its environment: a file that is not there is no section, one that is not the user's the
// process runs as, by the descriptor it was read through, is refused whole, and so is one that is not sections of keys.
export function fileConfiguration(files: Files, uid: number): Configuration {
    return {
        file: async (context) => {
            let read: Read;
            try {
                read = await files.read(context, file, mostFile);
            } catch (error) {
                if (held(error)?.mode.code === noFile.code) {
                    return new Map();
                }
                throw error;
            }
            const { bytes, owner } = read;
            if (owner !== uid) {
                throw new Error(
                    `${file} is not the engine's: it belongs to the user ${String(owner)}, and the engine runs as ${String(uid)}`,
                );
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
