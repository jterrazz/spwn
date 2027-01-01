import type { Folder, FolderFile, Unheard } from '../../../../application/fleet/gateway.ts';
import { inWords } from '../refused.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: the source of what ships with the app, whose files the templates page lists, and the one of the person's own.
const SHIPPED = 'spwn';
const OWN = 'yours';

// value: how the engine says why a source is not read: its code, the source, then the cause
// value: (packages/primitives/library/contract/modes.ts).
const SAID = /^library\.[a-z-]+: [^:]+: (?<cause>[\s\S]+)$/u;

// value: the causes the window has words of its own for, each by what the engine writes of it (apps/engine/opened.ts).
const CAUSES: readonly (readonly [RegExp, Exclude<Unheard['kind'], 'other'>])[] = [
    [/ is not there$/u, 'missing'],
    [/^macOS does not let Spwn read |\bEPERM\b/u, 'macos'],
    [/^your own rights do not let you read |\bEACCES\b/u, 'rights'],
];

/** Why a folder is not read, from the engine's sentence: a cause the window words itself, or that cause as it stands. */
export function unheardOf(unread: string): Unheard {
    const cause = SAID.exec(unread)?.groups?.cause ?? unread;
    const kind = CAUSES.find(([said]) => said.test(cause))?.[1];
    return kind === undefined ? { kind: 'other', said: inWords(cause) } : { kind };
}

const textsOf = (value: unknown, key: string): readonly string[] =>
    everyOf(isObject(value) ? value[key] : undefined, (one) =>
        typeof one === 'string' ? one : undefined,
    ) ?? [];

function fileOf(source: string, file: unknown): FolderFile | undefined {
    const [id, sentence] = [textOf(file, 'name'), textOf(file, 'summary')];
    if (id === undefined || sentence === undefined) {
        return undefined;
    }
    const under = `@${source}/`;
    const title = textOf(file, 'title')?.trim();
    return {
        faults: textsOf(file, 'faults'),
        id,
        name: id.startsWith(under) ? id.slice(under.length) : id,
        sentence,
        ...(title === undefined || title === '' ? {} : { title }),
    };
}

// value: the Machinefiles of a source, and none of its other kinds.
function machinefilesOf(name: string, source: unknown): readonly FolderFile[] | undefined {
    return everyOf(isObject(source) ? source.kinds : undefined, (kind) =>
        textOf(kind, 'kind') === 'machinefile'
            ? everyOf(isObject(kind) ? kind.files : undefined, (file) => fileOf(name, file))
            : [],
    )?.flat();
}

const placeOf = ({ name, own }: Folder): string => `${own ? 0 : 1}${name}`;

// value: where the Library finds Machinefiles, as `library.list` answers it: the person's own folder first, then each
// value: other by its name, whether it was read or not. A source that has an address and no folder here is listed while
// value: it is read; what ships is not.
export function foldersOf(answer: unknown): readonly Folder[] | undefined {
    const folders = everyOf(isObject(answer) ? answer.sources : undefined, (source) => {
        const name = textOf(source, 'source');
        const files = name === undefined ? undefined : machinefilesOf(name, source);
        if (name === undefined || files === undefined) {
            return;
        }
        const [path, unread] = [textOf(source, 'path'), textOf(source, 'unread')];
        if (name === SHIPPED || (path === undefined && unread !== undefined)) {
            return [];
        }
        return [
            {
                faults: textsOf(source, 'faults'),
                files,
                name,
                own: name === OWN,
                ...(path === undefined ? {} : { path }),
                ...(unread === undefined ? {} : { unheard: unheardOf(unread) }),
            },
        ];
    });
    return folders?.flat().toSorted((one, other) => placeOf(one).localeCompare(placeOf(other)));
}
