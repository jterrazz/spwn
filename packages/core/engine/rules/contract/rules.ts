import type { Acts, Confirms, Reads } from '../../../kernel/call/call.ts';
import { program } from '../../../kernel/configuration/place.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { declare, kept, refillable } from '../../../kernel/record/record.ts';
import {
    bool,
    Document,
    label,
    object,
    pattern,
    required,
    string,
    wire,
} from '../../../kernel/schema/schema.ts';

const caveat =
    'Some file systems reuse the disk identity Spwn recorded. Automatic deletion could erase a replacement disk. Turn this on only if nothing else creates machines on this Mac.';

export const catalogue = [
    {
        id: 'difference',
        kind: 'reports',
        sentence: 'A machine that differs from its Machinefile raises a need.',
    },
    {
        id: 'security',
        kind: 'acts',
        sentence:
            'Install security updates nightly with DNF or security-only unattended APT where authorized. Skip Homebrew and unsupported managers.',
    },
    {
        id: 'old-benches',
        kind: 'acts',
        sentence: 'Delete stopped throwaway benches older than a day.',
        caveat,
    },
    {
        id: 'disk',
        kind: 'blocks',
        sentence: 'Block a new machine if its disk would leave less than 15% free.',
    },
    { id: 'accounts', kind: 'blocks', sentence: 'Keep vault accounts off throwaway benches.' },
    {
        id: 'images',
        kind: 'acts',
        sentence: 'Free unused system images on Sunday.',
        caveat,
    },
] as const;
export type Id = (typeof catalogue)[number]['id'];
export type Last = {
    readonly at: string;
    readonly machines: number;
    readonly retried: number;
    readonly failed: number;
};
export type Rule = {
    readonly inherited?: boolean;
    readonly id: Id;
    readonly sentence: string;
    readonly caveat?: string;
    readonly kind: (typeof catalogue)[number]['kind'];
    readonly on: boolean;
    readonly last?: Last;
};
export type Upkeep = { readonly at: string };
type Rules = { readonly rules: readonly Rule[]; readonly upkeep: string };
const last = wire.document('Last', {
    at: wire.text(),
    machines: wire.integer(),
    retried: wire.integer(),
    failed: wire.integer(),
});
const words = catalogue.map((one) => one.id);
const rule = wire.document('Rule', {
    id: wire.words(...words),
    sentence: wire.text(),
    caveat: wire.sometimes(wire.text()),
    kind: wire.words('reports', 'acts', 'blocks'),
    on: wire.bool(),
    inherited: wire.sometimes(wire.bool()),
    last: wire.sometimes(last),
});
const upkeep = wire.document('Upkeep', { at: wire.text() });
const scope = {
    machine: { how: 'flag', help: 'a local guest for difference, security or accounts' },
} as const;
const input = { rule: { how: 'argument', help: 'the rule id from rules list' } } as const;
const selected = {
    ...input,
    ...scope,
    choice: { how: 'flag', help: 'on, off or inherit the fleet default' },
} as const;
const time = { at: { how: 'flag', help: 'local time as HH:MM' } } as const;
const unknown = new Mode({
    code: 'rules.unknown',
    type: refused,
    when: 'the rule id is unknown',
    repair: 'choose an id from rules list',
});
export const noGuest = new Mode({
    code: 'rules.no-machine',
    type: refused,
    when: 'this host has no machine of that name with rules of its own',
    repair: 'run `spwn machines list`, then name one that is not This Mac',
});
export const badChoice = new Mode({
    code: 'rules.bad-choice',
    type: refused,
    when: 'the choice is neither on, off nor inherit',
    repair: 'give --choice on, off or inherit',
});
export const fleetOnly = new Mode({
    code: 'rules.fleet-only',
    type: refused,
    when: 'the rule acts for all machines at once, so no machine has a choice of its own',
    repair: 'run `spwn rules enable <rule>` or `spwn rules disable <rule>`, for all machines',
});
export const badHour = new Mode({
    code: 'upkeep.bad-hour',
    type: refused,
    when: 'the hour is outside 00:00 through 23:59',
    repair: 'give --at a local time as HH:MM',
});
export const unproved = new Mode({
    code: 'rules.machine-unproved',
    type: failed,
    when: 'Spwn cannot prove it made the guest of a throwaway machine, so the nightly clean-up left it there',
    repair: 'for each one it cannot prove, look at what it holds, then run `spwn machines delete` with its name',
});
export const strange = new Mode({
    code: 'rules.machine-not-ours',
    type: failed,
    when: 'a different machine now has the name of a throwaway Spwn made, so the nightly clean-up left it alone',
    repair: 'keep that other machine, rename it or delete it with Tart: the clean-up never touches it, and Spwn has no command that forgets the throwaway alone',
});
export function named(id: string): (typeof catalogue)[number] {
    const found = catalogue.find((one) => one.id === id);
    if (found === undefined) {
        throw unknown.of(id);
    }
    return found;
}
export const list: Reads<typeof scope, Rules> = {
    answers: wire.document('Rules', { rules: wire.list(rule), upkeep: wire.text() }),
    errors: [noGuest],
    example: 'rules list',
    // value: a rule runs by itself, at the hour of the upkeep, and its latest run is listed.
    fresh: {
        after: [
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'rules.*',
            'upkeep.*',
        ],
        most: 60,
    },
    far: true,
    inputs: scope,
    mark: 'reads',
    name: 'rules.list',
    scope: 'never',
    summary: 'List the rules, their latest runs and the upkeep hour.',
};
export const enable: Confirms<typeof input, Rule> = {
    answers: rule,
    errors: [unknown],
    example: 'rules enable difference',
    inputs: input,
    mark: 'confirm',
    name: 'rules.enable',
    scope: 'never',
    summary: 'Turn on a rule by id.',
    yesFor: catalogue.filter((one) => 'caveat' in one).map((one) => one.id),
    confirm: ({ rule: id }) => {
        if (id === '') {
            return { consequence: 'Turn on this rule' };
        }
        const one = named(id);
        const consequence =
            'caveat' in one
                ? `${one.sentence} ${one.caveat}\n  ${program} rules enable ${one.id} --yes`
                : one.sentence;
        return { consequence };
    },
};
export const disable: Confirms<typeof input, Rule> = {
    answers: rule,
    errors: [unknown],
    example: 'rules disable difference --yes',
    inputs: input,
    mark: 'confirm',
    name: 'rules.disable',
    scope: 'never',
    summary: 'Turn off a rule by id.',
    confirm: ({ rule: id }) => ({
        consequence: id === '' ? 'Turn off this rule' : `Turn off this rule: ${named(id).sentence}`,
    }),
};

export const choose: Confirms<typeof selected, Rule> = {
    answers: rule,
    errors: [unknown, noGuest, badChoice, fleetOnly],
    example: 'rules choose difference --machine dev --choice inherit --yes',
    inputs: selected,
    mark: 'confirm',
    name: 'rules.choose',
    scope: 'never',
    summary: 'Set a local guest rule to on, off or inherit.',
    confirm: ({ rule: id, machine, choice: mode }) => ({
        consequence:
            id === '' ? 'Change a guest rule' : [machine, named(id).sentence, mode].join(' · '),
    }),
};

export const show: Reads<Record<never, never>, Upkeep> = {
    answers: upkeep,
    errors: [],
    example: 'upkeep show',
    // value: an act alone changes the hour, so its age only bounds what nobody foresaw.
    fresh: { after: ['upkeep.*', 'memory.reset'], most: 300 },
    far: true,
    inputs: {},
    mark: 'reads',
    name: 'upkeep.show',
    scope: 'never',
    summary: 'Show the default local hour for upkeep.',
};
export const set: Acts<typeof time, Upkeep> = {
    answers: upkeep,
    errors: [badHour],
    example: 'upkeep set --at 03:00',
    inputs: time,
    mark: 'acts',
    name: 'upkeep.set',
    scope: 'never',
    summary: 'Set the default local hour for upkeep.',
};

export const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;
const local = string(pattern(hour.source, 'a time as HH:MM'));
const enabled = bool();
const date = string();
export const schedule = new Document<Upkeep>({
    address: 'packages/core/engine/rules/README.md',
    kind: 'upkeep',
    root: object('upkeep', 'The fleet default.', {
        at: required(local, 'the local hour', label),
    }),
});
export const choice = new Document<{ readonly on: boolean }>({
    address: 'packages/core/engine/rules/README.md',
    kind: 'rule-switch',
    root: object('a switch', 'Whether the rule runs.', {
        on: required(enabled, 'the owner enabled it', label),
    }),
});
export const switches = declare('rules.switches', kept, choice, (key) =>
    key.slice(0, Math.max(0, key.indexOf('/'))),
);
export const day = new Document<{ readonly date: string }>({
    address: 'packages/core/engine/rules/README.md',
    kind: 'rule-night',
    root: object('a night', 'Local date already taken.', {
        date: required(date, 'local date', label),
    }),
});
export const nights = declare('rules.nights', refillable, day, (key) =>
    key.slice(0, Math.max(0, key.indexOf('/'))),
);
export const hours = declare('rules.upkeep', kept, schedule);
