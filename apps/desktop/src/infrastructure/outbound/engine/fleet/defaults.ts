import type { CreationDefaults } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import type { Link } from '../watched.ts';
import { heardAt, isObject, textOf, whenAvailable } from './asked.ts';

function defaults(key: string, answer: unknown): CreationDefaults {
    if (!isObject(answer) || !Array.isArray(answer.values)) {
        return {};
    }
    const row: unknown = answer.values[0];
    if (!isObject(row) || row.key !== key) {
        return {};
    }
    const { value } = row;
    if (key === 'image') {
        const image = typeof value === 'string' ? value.split('/').at(-1) : undefined;
        return image !== undefined && image !== '' ? { image } : {};
    }
    return sizes(value);
}

// value: the image and the size a preview says its file writes.
export function writtenOf(answer: unknown): CreationDefaults {
    const rows = isObject(answer) && Array.isArray(answer.values) ? answer.values : [];
    const said = (key: string): CreationDefaults =>
        defaults(key, { values: rows.filter((one) => textOf(one, 'key') === key) });
    return { ...said('image'), ...said('size') };
}

export function sizes(value: unknown): CreationDefaults {
    const cpus = isObject(value) ? value.cpus : undefined;
    const memory = textOf(value, 'memory');
    const disk = textOf(value, 'disk');
    return {
        ...(typeof cpus === 'number' ? { cpus: String(cpus) } : {}),
        ...(memory === undefined ? {} : { memory }),
        ...(disk === undefined ? {} : { disk }),
    };
}

// invariant: creation defaults never request the whole file.
export function defaultsOf(link: Link, file: string): Follow<CreationDefaults> {
    return (heard) => {
        let value: CreationDefaults = {};
        const stops = ['image', 'size'].map((key) =>
            whenAvailable(
                link,
                {
                    call: 'machinefile.explain',
                    input: { file, key, machine: 'This Mac' },
                    word: {},
                },
                (told) => {
                    if (told.kind === 'answer') {
                        value = { ...value, ...defaults(key, told.answer) };
                        heard({ kind: 'read', at: heardAt(link), kept: false, value });
                    }
                },
            ),
        );
        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    };
}
