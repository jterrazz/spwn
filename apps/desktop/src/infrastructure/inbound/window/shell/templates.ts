import type { Documents } from '../../../../application/gateway/documents.ts';
import { definition } from './definition.ts';
import type { Machinefile } from './drafts.ts';
import { parseDraft } from './drafts.ts';

// invariant: read the same bundled definitions as the store. Live availability comes from the fleet.
const files = import.meta.glob<string>(
    [
        '../../../../../../../store/machines/{machinefiles,images,packs,plugins}/*.yaml',
        '../../../../../../../store/machines/plugins/*/plugin.yaml',
    ],
    {
        eager: true,
        import: 'default',
        query: '?raw',
    },
);
function entries<T>(section: string, read: (source: string) => T): Record<string, T> {
    return Object.fromEntries(
        Object.entries(files)
            .filter(([path]) => path.includes(`/${section}/`))
            .map(([path, text]): [string, T] => [
                (path.split(`/${section}/`)[1] ?? '').replace(/(?:\/plugin)?\.yaml$/u, ''),
                read(text),
            ]),
    );
}
// invariant: the editor offers the same jobs and titles as the bundled store.
const jobs = import.meta.glob<string>(
    '../../../../../../../store/machines/machinefiles/*/job.yaml',
    { eager: true, import: 'default', query: '?raw' },
);

function names(documents: Documents, sources: Record<string, Machinefile>) {
    const jobsByName: Record<string, string> = {};
    for (const [path, text] of Object.entries(jobs)) {
        const key = path.split('/').at(-2);
        const job = documents.read(text);
        if (
            key !== undefined &&
            Object.hasOwn(sources, key) &&
            typeof job === 'object' &&
            job !== null &&
            'title' in job &&
            typeof job.title === 'string'
        ) {
            jobsByName[key] = job.title;
        }
    }
    return jobsByName;
}

export function catalogueOf(documents: Documents) {
    const machinefiles = entries<Machinefile>('machinefiles', (source) =>
        parseDraft(source, documents),
    );
    return {
        machinefiles,
        images: entries('images', (source) => definition(source, 'image', documents)),
        packs: entries('packs', (source) => definition(source, 'pack', documents)),
        plugins: entries('plugins', (source) => definition(source, 'plugin', documents)),
        jobNames: names(documents, machinefiles),
    };
}
export type Catalogue = ReturnType<typeof catalogueOf>;
