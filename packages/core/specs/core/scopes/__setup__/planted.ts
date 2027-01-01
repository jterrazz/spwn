import type { Operation, Operations } from '../../../../engine/engine/contract/operations.ts';
import type { Status } from '../../../../engine/engine/contract/status.ts';
import type { Images } from '../../../../machine/image/contract/documents.ts';
import type {
    Console,
    Copied,
    Deleted,
    Detail,
    Fleet,
    Machine,
    Reached,
} from '../../../../machine/machine/contract/documents.ts';

// value: made up words: a folder of the Mac, an address, a secret, the name of the Mac and the one of its owner.
export const secrets = [
    '/Users/zelda/hidden',
    '192.168.64.77',
    'made-up-token',
    'Hyrule-MacBook',
    'zelda',
];

export const planted = secrets.join(' ');

const maker = { creation: 'old@20261129T000000Z', gone: true, id: 'old', name: 'Old Box' };

const machine = {
    disk: 3,
    ephemeral: false,
    id: 'lab',
    maker,
    name: 'lab',
    note: planted,
    state: 'running',
    system: 'macos',
    title: planted,
} satisfies Machine;

const fleet = { machines: [machine, { ...machine, id: 'mac', kind: 'mac', name: planted }] };

const reached = { address: planted, config: planted, machine: 'lab' } satisfies Reached;

const operation = {
    by: 'owner',
    call: 'machines.start',
    cancellable: true,
    ended: 2,
    failure: 'machine.no-machine',
    id: '0f3a',
    label: 'lab',
    said: planted,
    started: 1,
    state: 'failed',
    steps: [{ name: planted, shown: { address: planted, code: planted }, state: 'done' }],
    target: { kind: 'machine', name: 'lab' },
} satisfies Operation;

// value: the whole document of each call some scope opens, with those words in every field that could hold one.
export const full: Readonly<Record<string, object>> = {
    'engine.completion': {},
    'engine.status': { open: true, pid: 7, since: planted, socket: planted } satisfies Status,
    'images.list': {
        images: [{ name: 'macos', size: 1, source: planted, state: planted, system: 'macos' }],
    } satisfies Images,
    'machines.cp': {
        bytes: 1,
        destination: 'lab:/tmp/b',
        note: planted,
        source: 'lab:/tmp/a',
    } satisfies Copied,
    'machines.create': machine,
    'machines.delete': { id: 'lab', name: 'lab', note: planted } satisfies Deleted,
    'machines.edit': machine,
    'machines.exec': reached,
    'machines.list': fleet satisfies Fleet,
    'machines.logs': { id: 'lab', lines: ['a line'], name: 'lab' } satisfies Console,
    'machines.restart': machine,
    'machines.show': {
        cpus: 2,
        doubt: planted,
        id: 'lab',
        maker,
        memory: 4,
        name: 'lab',
        pages: [
            {
                call: planted,
                icon: planted,
                id: planted,
                order: 1,
                pattern: planted,
                title: planted,
            },
        ],
        seen: planted,
        state: 'running',
    } satisfies Detail,
    'machines.ssh': reached,
    'machines.start': machine,
    'machines.stop': machine,
    'machines.watch': fleet satisfies Fleet,
    'operations.cancel': operation,
    'operations.follow': operation,
    'operations.list': { operations: [operation] } satisfies Operations,
    'operations.watch': operation,
};

// value: what each call is asked of lab, where it asks for something.
export const inputs: Readonly<Record<string, object>> = {
    'engine.completion': { shell: 'zsh' },
    'machines.cp': { destination: 'lab:/tmp/b', source: 'lab:/tmp/a' },
    'machines.create': { image: 'base', name: 'new' },
    'machines.delete': { name: 'lab' },
    'machines.edit': { cpus: '2', machine: 'lab' },
    'machines.exec': { machine: 'lab' },
    'machines.logs': { machine: 'lab' },
    'machines.restart': { machine: 'lab' },
    'machines.show': { name: 'lab' },
    'machines.ssh': { machine: 'lab' },
    'machines.start': { name: 'lab' },
    'machines.stop': { machine: 'lab' },
    'operations.cancel': { id: '0f3a' },
    'operations.follow': { id: '0f3a' },
};
