import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import type { Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';

type Mapping = ReadonlyMap<string, Plain>;

/** A job the store ships, as the engine serves it: what lists it, and what its own page says. */
export type Shipped = {
    readonly listed: Readonly<Record<string, unknown>> & { readonly name: string };
    readonly skills: readonly { readonly name: string; readonly summary: string }[];
    readonly start: { readonly sample: string; readonly waits: readonly string[] };
};

// invariant: the store's own files, never a copy of what they say.
const STORE = '../../../../../store/machines/';
const FILES = import.meta.glob<string>(
    [
        '../../../../../store/machines/machinefiles/*.yaml',
        '../../../../../store/machines/machinefiles/*/job.yaml',
        '../../../../../store/machines/packs/*.yaml',
        '../../../../../store/machines/plugins/*.yaml',
    ],
    { eager: true, import: 'default', query: '?raw' },
);

const mapping = (value: Plain | undefined): value is Mapping => value instanceof Map;

function fileAt(path: string): Mapping {
    const raw = FILES[`${STORE}${path}`];
    const read = raw === undefined ? undefined : plain(raw);
    if (!mapping(read)) {
        throw new TypeError(`the store holds no ${path}`);
    }
    return read;
}

const listed = (value: Plain | undefined): value is readonly Plain[] => Array.isArray(value);

function listIn(file: Mapping, key: string): readonly Plain[] {
    const value = file.get(key);
    return listed(value) ? value : [];
}

const wordsIn = (file: Mapping, key: string): readonly string[] =>
    listIn(file, key).filter((one) => typeof one === 'string');

function wordIn(file: Mapping, key: string): string {
    const value = file.get(key);
    if (typeof value !== 'string' || value === '') {
        throw new TypeError(`a file of the store says no ${key}`);
    }
    return value;
}

const pathOf = (kind: string, name: string): string =>
    `${kind}/${name.replace(/^@spwn\//u, '')}.yaml`;

// value: what a file installs, itself last: its packs, then its plugins, each after the ones it requires.
function installed(path: string, seen: Set<string>): readonly Mapping[] {
    if (seen.has(path)) {
        return [];
    }
    seen.add(path);
    const file = fileAt(path);
    const under = [
        ...wordsIn(file, 'packs').map((name) => pathOf('packs', name)),
        ...[...wordsIn(file, 'requires'), ...wordsIn(file, 'plugins')].map((name) =>
            pathOf('plugins', name),
        ),
    ];
    return [...under.flatMap((one) => installed(one, seen)), file];
}

// invariant: a skill is said in the words of the first plugin that installs it.
function skillsOf(name: string, shown: readonly string[]): Shipped['skills'] {
    const skills = new Map<string, string>();
    for (const file of installed(pathOf('machinefiles', name), new Set())) {
        for (const skill of listIn(file, 'skills').filter(mapping)) {
            const named = wordIn(skill, 'name');
            if (shown.includes(named) && !skills.has(named)) {
                skills.set(named, wordIn(skill, 'summary'));
            }
        }
    }
    const missing = shown.find((one) => !skills.has(one));
    if (missing !== undefined) {
        throw new TypeError(`nothing ${name} installs has the skill ${missing}`);
    }
    return [...skills].map(([named, summary]) => ({ name: named, summary }));
}

function shippedBy(name: string): Shipped {
    const card = fileAt(`machinefiles/${name}/job.yaml`);
    const start = card.get('start');
    if (!mapping(start)) {
        throw new TypeError(`${name} does not say how it starts`);
    }
    const tags = wordsIn(card, 'tags');
    const accounts = card.get('accounts');
    return {
        listed: {
            accounts: mapping(accounts) ? Object.fromEntries(accounts) : {},
            icon: wordIn(card, 'icon'),
            name: `@spwn/${name}`,
            proof: wordIn(card, 'proof'),
            sector: tags[0],
            summary: wordIn(fileAt(pathOf('machinefiles', name)), 'summary'),
            system: wordIn(card, 'system'),
            tags,
            title: wordIn(card, 'title'),
        },
        skills: skillsOf(name, wordsIn(card, 'skills')),
        start: { sample: wordIn(start, 'sample'), waits: wordsIn(start, 'waits') },
    };
}

/** Every job the store ships. */
export const shippedJobs = (): readonly Shipped[] =>
    Object.keys(FILES).flatMap((path) => {
        const name = /machinefiles\/(?<name>[^/]+)\/job\.yaml$/u.exec(path)?.groups?.name;
        return name === undefined ? [] : [shippedBy(name)];
    });

function answerOf(jobs: readonly Shipped[], call: string, name: unknown): unknown {
    if (call === 'library.list') {
        const files = jobs.map((one) => one.listed);
        return { sources: [{ kinds: [{ files, kind: 'machinefile' }], source: 'spwn' }] };
    }
    const job = jobs.find((one) => one.listed.name === name);
    return call === 'library.show' && job !== undefined
        ? { kind: 'machinefile', name, names: [], skills: job.skills, start: job.start, text: '' }
        : undefined;
}

/** An engine whose Library is the store of this tree. */
export function stored(transport: Transport): Transport {
    const jobs = shippedJobs();
    return (call, input, heard, word) => {
        const answer = answerOf(jobs, call, input.name);
        if (answer === undefined) {
            return transport(call, input, heard, word);
        }
        heard({ kind: 'line', line: JSON.stringify({ answer }) });
        return () => undefined;
    };
}
