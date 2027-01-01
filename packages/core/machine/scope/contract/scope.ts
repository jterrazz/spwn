import {
    bool,
    Document,
    enumOf,
    label,
    list,
    nonEmpty,
    object,
    optional,
    required,
    string,
    unique,
    wire,
} from '../../../kernel/schema/schema.ts';

// value: what a machine may ask of Spwn about machines, from the least to the most: each holds those before it.
export const scopes = ['machines:view', 'machines:use', 'machines:manage'] as const;

// value: the document of the key `spwn` of a Machinefile.
const listed = wire.list(wire.words(...scopes));

export const wantedDocument = wire.document('', { scopes: wire.sometimes(listed) });

// value: what the memory keeps for one creation of a machine: what its owner gave it, the disk it was given to, and the
// file and the plan that gave it.
export type Granted = {
    readonly creation: string;
    readonly disk?: string;
    readonly scopes?: readonly string[];
    readonly protected?: boolean;
    readonly file?: string;
    readonly plan?: string;
    readonly at: string;
};

const filled = string(nonEmpty());

const kept = enumOf(
    { says: 'it looks at the machines', value: 'machines:view' },
    { says: 'it also starts and stops them, and runs commands in them', value: 'machines:use' },
    { says: 'it also creates, changes and deletes them', value: 'machines:manage' },
);

const each = list(kept, unique());

const root = object(
    'the scopes of a machine',
    'What the owner of this Mac gave one creation of a machine, by applying its Machinefile.',
    {
        creation: required(
            filled,
            'the creation of the machine, the key of its record: its id, an `@`, then when it was made',
            label,
        ),
        disk: optional(
            filled,
            'the identity of its disk when a scope was given; a scope kept with another identity gives nothing',
            label,
        ),
        scopes: optional(
            each,
            'what it may ask of Spwn about machines; it only looks when left out',
            label,
        ),
        protected: optional(
            bool(),
            'whether no machine may delete it, only the owner; none when left out',
            label,
        ),
        file: optional(filled, 'the file that said it last', label),
        plan: optional(filled, 'the digest of the plan that was applied last', label),
        at: required(filled, 'when it was written, in UTC', label),
    },
);

export const grantedDocument = new Document<Granted>({
    address: 'packages/core/machine/scope/README.md',
    kind: 'machine-scopes',
    root,
});
