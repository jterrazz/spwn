import type { Folder, FolderFile } from '../../../../application/fleet/gateway.ts';
import type { Unheard } from '../../../../application/fleet/unheard.ts';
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
    [/ is not there$|: no folder is there$/u, 'missing'],
    [/^macOS does not let Spwn read |\bEPERM\b/u, 'macos'],
    [/^your own rights do not let you read |\bEACCES\b/u, 'rights'],
    [/^others can write /u, 'others'],
    [/ belongs to another user$/u, 'another'],
    [/ is a link(?:$|: )/u, 'link'],
    [/ now leads to /u, 'moved'],
    [/ is no folder$/u, 'file'],
    [
        / is the root of the disk or your home itself$| holds the data of Spwn, or lies in it$/u,
        'closed',
    ],
];

/** Why a folder is not read, from the engine's sentence: a cause the window words itself, or that cause as it stands. */
export function unheardOf(unread: string): Unheard {
    return causeOf(SAID.exec(unread)?.groups?.cause ?? unread);
}

/** What keeps a folder from being read, from the cause alone, as a refusal of `sources.open` carries it. */
export function causeOf(cause: string): Unheard {
    const kind = CAUSES.find(([said]) => said.test(cause))?.[1];
    return kind === undefined ? { kind: 'other', said: inWords(cause) } : { kind };
}

// value: how the engine says that a file of a folder, or a folder in it, is not read, after where it is when it says so, before the cause.
const UNREAD = /^(?<where>.*?)(?:it|the folder) cannot be read: (?<cause>[\s\S]+)$/u;
const SHARING = 'In Finder, choose File, Get Info, and under Sharing & Permissions';

// value: why one file or folder in a folder that is read is not, in the window's words, then what to do of it.
const FILE: Readonly<Partial<Record<Unheard['kind'], string>>> = {
    another: 'it belongs to another user, so it is not read. Put a copy of your own in its place.',
    link: 'it is a link, which is never followed. Put the file or the folder itself in its place.',
    macos: 'macOS keeps it closed. Allow this app in System Settings, under Privacy & Security, Files & Folders.',
    others: `other people can change it, so it is not read. ${SHARING} give everyone but you Read only.`,
    rights: `you do not have the right to read it. ${SHARING} give yourself Read only.`,
};

function faultOf(fault: string): string {
    const { cause = '', where = '' } = UNREAD.exec(fault)?.groups ?? {};
    const worded = FILE[causeOf(cause).kind];
    return worded === undefined ? fault : `${where.replace(/\/: $/u, ': ')}${worded}`;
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
        faults: textsOf(file, 'faults').map(faultOf),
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
        const [expects, path, unread] = [
            textOf(source, 'expects'),
            textOf(source, 'path'),
            textOf(source, 'unread'),
        ];
        if (name === SHIPPED || (path === undefined && unread !== undefined)) {
            return [];
        }
        return [
            {
                faults: textsOf(source, 'faults').map(faultOf),
                files,
                name,
                own: name === OWN,
                ...(expects === undefined ? {} : { expects }),
                ...(path === undefined ? {} : { path }),
                ...(unread === undefined ? {} : { unheard: unheardOf(unread) }),
            },
        ];
    });
    return folders?.flat().toSorted((one, other) => placeOf(one).localeCompare(placeOf(other)));
}
