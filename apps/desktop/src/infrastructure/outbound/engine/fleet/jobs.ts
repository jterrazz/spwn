import type { Fleet, Guest, Job, Tool } from '../../../../application/fleet/gateway.ts';
import type { Operation } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import { operationOf } from '../operation.ts';
import type { Store } from '../store.ts';
import type { Link } from '../watched.ts';
import { aboutOf } from './about.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { defaultsOf, sizes } from './defaults.ts';
import { previewedOf } from './foreseen.ts';
import type { Known } from './placed.ts';
import { placedOf } from './placed.ts';

const builtIn = /^@spwn\/[a-z0-9][a-z0-9._-]*$/u;

async function read(link: Link, call: string, input: Readonly<Record<string, string>> = {}) {
    const told = await once(link, { call, input, word: {} });
    return told.kind === 'answer' ? told.answer : undefined;
}

function plugin(value: unknown): Tool | undefined {
    if (typeof value === 'string') {
        return builtIn.test(value) ? { name: value } : undefined;
    }
    const name = textOf(value, 'name');
    const version = textOf(value, 'version');
    const via = textOf(value, 'via');
    if (
        !isObject(value) ||
        name === undefined ||
        !builtIn.test(name) ||
        version === undefined ||
        via === undefined ||
        !/^[a-z0-9.-]+$/u.test(via) ||
        !/^[a-zA-Z0-9.+_-]+$/u.test(version) ||
        Object.keys(value).length !== 3
    ) {
        return;
    }
    return { name, via, version };
}

async function explained(link: Link, file: string, key: string) {
    const answer = await read(link, 'machinefile.explain', { file, key, machine: 'This Mac' });
    if (
        !isObject(answer) ||
        answer.file !== file ||
        answer.machine !== 'This Mac' ||
        !Array.isArray(answer.values) ||
        answer.values.length !== 1
    ) {
        return;
    }
    const row: unknown = answer.values[0];
    return isObject(row) && row.key === key && row.from === file ? row.value : undefined;
}

async function identity(link: Link) {
    const status = await read(link, 'engine.status');
    if (
        !isObject(status) ||
        status.open !== true ||
        typeof status.pid !== 'number' ||
        !Number.isSafeInteger(status.pid) ||
        status.pid <= 0 ||
        (textOf(status, 'since') ?? '') === ''
    ) {
        return;
    }
    return [status.pid, status.since];
}

// invariant: a file somebody can edit is told by its preview alone, whose digest sums every source read for it: the file,
// invariant: its parents, its packs and its plugins. With no preview it is no job, and is reviewed after its creation.
async function ownOf(link: Link, file: string): Promise<Job | undefined> {
    const [engine, seen] = await Promise.all([identity(link), previewedOf(link, file)]);
    if (!engine || !seen) {
        return;
    }
    const { defaults, foreseen } = seen;
    return {
        ...(Object.keys(defaults).length === 0 ? {} : { defaults }),
        file,
        foreseen,
        packs: [],
        previewed: true,
        snapshot: JSON.stringify([file, engine, foreseen.digest]),
        tools: foreseen.plugins.map(({ name }) => ({ name })),
    };
}

// invariant: the engine embeds the built-in store for its lifetime. A mutable Library name
// invariant: and a summary cannot identify the contents of an editable file.
async function jobOf(link: Link, file: string): Promise<Job | undefined> {
    if (!builtIn.test(file)) {
        return await ownOf(link, file);
    }
    const engine = await identity(link);
    if (!engine) {
        return;
    }
    const [image, size, plugins, bundles] = await Promise.all(
        ['image', 'size', 'plugins', 'packs'].map(async (key) => await explained(link, file, key)),
    );
    const tools = everyOf(plugins, plugin);
    const packs = everyOf(bundles, (value) =>
        typeof value === 'string' && builtIn.test(value) ? value : undefined,
    );
    if (
        !tools ||
        !packs ||
        !tools.length ||
        typeof image !== 'string' ||
        !builtIn.test(image) ||
        !isObject(size)
    ) {
        return;
    }
    const snapshot = JSON.stringify([file, engine, image, size, plugins, bundles]);
    return { file, tools, packs, snapshot, defaults: { ...sizes(size), image: image.slice(6) } };
}

function latest(answer: unknown, claim: Operation): boolean {
    const operations = everyOf(isObject(answer) ? answer.operations : undefined, operationOf);
    const current = operations?.filter(
        (one) =>
            one.target.kind === 'machine' &&
            one.target.name === claim.target &&
            one.call === 'machines.create' &&
            one.started >= claim.started,
    );
    const [made] = current ?? [];
    return (
        current?.length === 1 &&
        made?.id === claim.id &&
        made.started === claim.started &&
        made.state === 'done' &&
        made.ended !== undefined
    );
}

function localGuest(known: Known, guest: Guest): boolean {
    const device = known.devices?.find((one) => one.local);
    const machine = device && servedOf(device.machines)?.find((one) => one.id === guest.id);
    return (
        device?.reach === 'ok' &&
        placedOf(known, guest.id)?.machine === guest.id &&
        machine?.name === guest.name &&
        machine.power === guest.state &&
        machine.life !== 'temporary'
    );
}

// value: the source a listing names for a file: the one its name says, else the person's own.
const sourceOf = (file: string): string =>
    file.startsWith('@') ? (file.split('/')[0] ?? '') : 'project';

function follows(files: unknown, id: string, file: string): boolean {
    return (
        isObject(files) &&
        files.machine === id &&
        Array.isArray(files.files) &&
        files.files.length === 1 &&
        textOf(files.files[0], 'source') === sourceOf(file) &&
        textOf(files.files[0], 'file') === file
    );
}

function same(detail: unknown, guest: Guest): boolean {
    return (
        isObject(detail) &&
        detail.id === guest.id &&
        detail.name === guest.name &&
        detail.state === guest.state &&
        detail.kind === undefined &&
        detail.ephemeral !== true
    );
}

// invariant: `acting` holds no guest while the list is stale, so a stale list verifies none.
function verifyOf(link: Link, acting: () => Known): NonNullable<Fleet['verify']> {
    return async (job, guest, claim) => {
        const { id } = guest;
        const local = (): boolean => localGuest(acting(), guest);
        if (
            !claim.spawn ||
            claim.target !== id ||
            !/^[a-z0-9][a-z0-9-]{0,62}$/u.test(id) ||
            id === 'this-mac'
        ) {
            return false;
        }
        const current = await jobOf(link, job.file);
        if (!local() || current?.snapshot !== job.snapshot) {
            return false;
        }
        const files = await read(link, 'machinefile.list', { machine: id });
        if (!follows(files, id, job.file)) {
            return false;
        }
        const detail = await read(link, 'machines.show', { name: id });
        const operations = await read(link, 'operations.list');
        return local() && same(detail, guest) && latest(operations, claim);
    };
}

// value: what the window reads of a job: its steps, whether its guest still matches, and its default sizes.
export function jobs(
    { link, store }: { readonly link: Link; readonly store: Store },
    acting: () => Known,
): Pick<Fleet, 'about' | 'defaults' | 'job' | 'verify'> {
    return {
        about: (file) => aboutOf(store, file),
        defaults: (file) => defaultsOf(link, file),
        job: async (file) => {
            const job = await jobOf(link, file);
            if (!job || !builtIn.test(file)) {
                return job;
            }
            const seen = await previewedOf(link, file);
            return { ...job, foreseen: seen?.foreseen };
        },
        verify: verifyOf(link, acting),
    };
}
