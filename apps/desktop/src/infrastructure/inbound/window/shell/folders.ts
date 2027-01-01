import type { Documents } from '../../../../application/gateway/documents.ts';
import type { Definition } from './definition.ts';
import { definition } from './definition.ts';
import type { Machinefile } from './drafts.ts';
import { parseDraft } from './drafts.ts';
import { parents, pluginName } from './selections.ts';
import { sourceOf } from './source.ts';

type LocalFile = Pick<File, 'arrayBuffer' | 'size' | 'webkitRelativePath'>;
type Entry = { name: string; path: string; doc: Machinefile; source: string };
type Issue = { path: string; detail: string };
type Item = {
    kind: 'machinefiles' | 'packs' | 'plugins';
    name: string;
    path: string;
    file: LocalFile;
};
export type Folder = {
    name: string;
    alias: string;
    files: Entry[];
    plugins: Map<string, Definition>;
    packs: Map<string, Definition>;
    issues: Issue[];
};

function manifestName(kind: string, entry: string, extra?: string) {
    const suffix = /\.ya?ml$/iu;
    if (!suffix.test(extra ?? entry)) {
        return;
    }
    if (extra === undefined) {
        return entry.replace(suffix, '');
    }
    return extra.replace(suffix, '') === kind.slice(0, -1) ? entry : undefined;
}

function manifest(file: LocalFile): Item | undefined {
    const [, kind, entry, extra, ...other] = file.webkitRelativePath.split('/');
    if (
        entry === undefined ||
        entry === '' ||
        other.length ||
        (kind !== 'machinefiles' && kind !== 'plugins' && kind !== 'packs')
    ) {
        return undefined;
    }
    const name = manifestName(kind, entry, extra);
    if (name === undefined || name.startsWith('.')) {
        return undefined;
    }
    return { kind, name, file, path: file.webkitRelativePath.split('/').slice(1).join('/') };
}

export function validAlias(value: string): boolean {
    return value !== 'spwn' && /^[a-z0-9][a-z0-9-]{0,62}$/u.test(value);
}

function aliasFor(folder: Folder): string {
    const aliases = new Set<string>();
    const bases = new Set(folder.files.map((entry) => entry.name));
    function consider(ref: string, local: { has: (name: string) => boolean }) {
        const match = /^@(?<alias>[a-z0-9-]+)\/(?<id>[a-z0-9-]+)$/u.exec(ref);
        const { alias, id } = match?.groups ?? {};
        if (alias !== undefined && validAlias(alias) && id !== undefined && local.has(id)) {
            aliases.add(alias);
        }
    }
    for (const { doc } of folder.files) {
        for (const name of parents(doc)) {
            consider(name, bases);
        }
        for (const name of doc.packs ?? []) {
            consider(name, folder.packs);
        }
        for (const plugin of doc.plugins ?? []) {
            consider(pluginName(plugin), folder.plugins);
        }
    }
    const first = [...aliases][0];
    const name = folder.name.toLowerCase();
    if (aliases.size === 1 && first !== undefined) {
        return first;
    }
    return validAlias(name) ? name : 'local';
}

async function add(folder: Folder, item: Item, documents: Documents) {
    const { file, kind, name, path } = item;
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/u.test(name)) {
        throw new Error('Use a lowercase file name with letters, digits or dashes.');
    }
    const source = await sourceOf(file);
    if (kind === 'machinefiles') {
        folder.files.push({ name, path, source, doc: parseDraft(source, documents) });
    } else {
        folder[kind].set(name, definition(source, kind.slice(0, -1), documents));
    }
}

function candidates(files: readonly LocalFile[], name: string) {
    const seen = new Set<string>();
    const duplicate = new Set<string>();
    const items: Item[] = [];
    let bytes = 0;
    for (const file of files) {
        const item = manifest(file);
        if (!item) {
            continue;
        }
        if (!name || !file.webkitRelativePath.startsWith(`${name}/`)) {
            throw new Error('Choose one folder at a time.');
        }
        bytes += file.size <= 500_000 ? file.size : 0;
        if (items.length >= 1000 || bytes > 12_000_000) {
            throw new Error(
                'Choose a smaller folder with at most 1,000 definitions and 12 MB of YAML.',
            );
        }
        const id = `${item.kind}/${item.name}`;
        if (seen.has(id)) {
            duplicate.add(id);
        }
        seen.add(id);
        items.push(item);
    }
    return { items, duplicate };
}

// invariant: the browser grants a snapshot. Read only manifest paths in that snapshot, never a path from YAML.
export async function readFolder(
    files: readonly LocalFile[],
    documents: Documents,
): Promise<Folder> {
    const name = files[0]?.webkitRelativePath.split('/')[0] ?? '';
    const folder: Folder = {
        name,
        alias: '',
        files: [],
        plugins: new Map(),
        packs: new Map(),
        issues: [],
    };
    const { items, duplicate } = candidates(files, name);
    for (const item of items) {
        if (duplicate.has(`${item.kind}/${item.name}`)) {
            folder.issues.push({ path: item.path, detail: 'Keep one definition with this name.' });
            continue;
        }
        try {
            await add(folder, item, documents);
        } catch (error) {
            folder.issues.push({ path: item.path, detail: String(error).slice(0, 180) });
        }
    }
    folder.files.sort((a, b) => a.name.localeCompare(b.name));
    folder.alias = aliasFor(folder);
    return folder;
}
