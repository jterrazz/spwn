import { wire } from '../../../../kernel/schema/schema.ts';

export const foretold = wire.document('', {
    seen: wire.sometimes(wire.text()),
    steps: wire.list(wire.text()),
    writes: wire.list(wire.text()),
});

// value: the install of a plugin on dev, on the owner's word typed again.
export function installing(...named: readonly string[]): readonly string[] {
    return ['plugins', 'install', '--on', 'dev', ...named, '--confirm', named.join(' ')];
}

// value: an update on dev, the plugins named typed again, or dev's name when none is.
export function updating(...named: readonly string[]): readonly string[] {
    return ['plugins', 'update', '--on', 'dev', ...named, '--confirm', named.join(' ') || 'dev'];
}

// value: the removal of a plugin from dev, on the owner's word typed again.
export function removal(...named: readonly string[]): readonly string[] {
    return ['plugins', 'remove', '--on', 'dev', ...named, '--confirm', named.join(' ')];
}

// value: the plan of plugins on dev.
export const planning = (...named: readonly string[]): readonly string[] => [
    'plugins',
    'plan',
    '--on',
    'dev',
    ...named,
];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// value: the digest an answer of a plan names its steps by.
export function digestOf(told: readonly [unknown, string, string]): string {
    const read: unknown = JSON.parse(told[1]);
    return isRecord(read) && typeof read.digest === 'string' ? read.digest : '';
}

// value: the install of a plugin on dev, on the owner's word typed again, handed the digest of the plan shown.
export const seeing = (digest: string, ...named: readonly string[]): readonly string[] => [
    ...installing(...named),
    '--seen',
    digest,
];
