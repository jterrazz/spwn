import { TERMS } from '../../../../application/fleet/held.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { SettingLevel } from '../../../../application/fleet/scope.ts';
import { list, text } from '../../../../application/fleet/viewed.ts';
import { creating } from './creating.ts';
import { targetsOf, verified } from './placed.ts';
import type { Known, Mine } from './placed.ts';

// value: one asking of the engine an act is: the call by its name, the input its contract declares and nothing else,
// value: what it is made on, which the engine places in the input its declaration names and which is therefore never
// value: written in the input too, the word its contract takes, and what the live line names once it ran; `whole` is
// value: the sentence the live line says instead, for an act whose target is not what changed.
export type Asking = {
    readonly call: string;
    readonly input: Readonly<Record<string, string>>;
    readonly said: string;
    readonly whole?: string;
    readonly target: string;
    readonly word: 'none' | 'typed' | 'yes';
};

// invariant: a form is carried only when the window gave every input it names, each with a value, and no other: an
// input the mapping does not read is never dropped in silence, the form is not carried.
function given(call: Call, keys: readonly string[], may: readonly string[] = []): boolean {
    const held = Object.keys(call.inputs);
    return (
        keys.every(
            (key) => list(call, key).length > 0 && list(call, key).every((one) => one !== ''),
        ) && held.every((key) => keys.includes(key) || may.includes(key))
    );
}

// value: an act made on one thing, named once as its target.
function on(
    call: string,
    target: string,
    word: Asking['word'],
    input: Asking['input'] = {},
): readonly Asking[] {
    return [{ call, input, said: target, target, word }];
}

// value: an act made on this Mac itself, with the sentence it ends in.
function whole(
    ends: string,
    call: string,
    word: Asking['word'],
    input: Asking['input'] = {},
): readonly Asking[] {
    return on(call, 'This Mac', word, input).map((one) => ({ ...one, whole: ends }));
}

function direct(
    call: Call,
    keys: readonly string[],
    word: Asking['word'] = 'none',
): readonly Asking[] | undefined {
    if (!given(call, keys)) {
        return undefined;
    }
    const input = Object.fromEntries(keys.map((key) => [key, text(call, key)]));
    return [{ call: call.name, input, target: '', said: Object.values(input).join(' '), word }];
}

function levelOf(call: Call): SettingLevel | undefined {
    if (call.level !== undefined) {
        return call.inputs.for === undefined && call.inputs.with === undefined
            ? call.level
            : undefined;
    }
    const place = text(call, 'for');
    if (call.inputs.with !== undefined) {
        return place === 'This Mac' && text(call, 'with') === 'machines'
            ? { kind: 'shared' }
            : undefined;
    }
    return place === 'all' ? { kind: 'all' } : { kind: 'machine', machine: place };
}

function setting(call: Call, mine: Mine): readonly Asking[] | undefined {
    const set = call.name === 'settings.set';
    const name = text(call, 'name');
    const level = levelOf(call);
    const required = call.level === undefined ? ['for', 'name'] : ['name'];
    if (
        level === undefined ||
        (level.kind === 'machine' && level.machine !== 'This Mac' && !mine(level.machine)) ||
        !given(
            call,
            set ? [...required, 'value'] : required,
            set ? ['bare', 'with'] : ['seen', 'with'],
        ) ||
        [
            'network',
            'awake',
            'storage',
            'servers',
            'usage',
            'virtualization',
            'virtual',
            'accounts',
            'passwords',
        ].includes(name)
    ) {
        return undefined;
    }
    return atLevel(call, level, name);
}

function atLevel(call: Call, level: SettingLevel, name: string): readonly Asking[] {
    const set = call.name === 'settings.set';
    const seen = text(call, 'seen');
    const target =
        level.kind === 'machine' ? level.machine : level.kind === 'shared' ? 'This Mac' : '';
    return on(call.name, target, 'yes', {
        name,
        ...(set ? { value: text(call, 'value') } : {}),
        ...(level.kind === 'all' ? { all: 'true' } : {}),
        ...(level.kind === 'shared' ? { 'with-machines': 'true' } : {}),
        ...(seen === '' ? {} : { seen }),
    }).map((one) => ({
        ...one,
        whole:
            level.kind === 'machine'
                ? set
                    ? `${name} set on ${target}`
                    : `${name} removed for ${target}`
                : `Shared ${name} choice ${set ? 'saved' : 'removed'}`,
    }));
}

// invariant: apply requires one reviewed digest per target, in order.
function applying(call: Call, mine: Mine): readonly Asking[] | undefined {
    const [machines, seen] = [list(call, 'machines'), list(call, 'seen')];
    const only = text(call, 'only');
    const remove = text(call, 'remove') === 'true';
    return given(call, ['machines', 'seen'], ['only', 'remove']) &&
        (call.inputs.only === undefined || only !== '') &&
        (call.inputs.remove === undefined || (remove && machines.length === 1)) &&
        seen.length === machines.length &&
        machines.every(mine)
        ? machines.flatMap((machine, index) =>
              on('machinefile.apply', machine, remove ? 'typed' : 'yes', {
                  seen: seen[index] ?? '',
                  ...(only === '' ? {} : { only }),
                  ...(remove ? { remove: 'true' } : {}),
              }),
          )
        : undefined;
}

function single(key: 'machine' | 'name', word: 'typed' | 'yes') {
    return (call: Call, mine: Mine) => {
        const id = call.inputs[key];
        return given(call, [key]) && typeof id === 'string' && mine(id)
            ? on(call.name, id, word)
            : undefined;
    };
}

// value: each act the window forms that a contract of the engine carries, mapped from the window's inputs to
// value: that contract's (cited by its file under core/ and extensions/). A `confirm` contract that names what it
// value: destroys takes that name typed; every other takes the yes.
const WIRED: Readonly<Record<string, (call: Call, mine: Mine) => readonly Asking[] | undefined>> = {
    // value: extensions/accounts/contract/signins.ts, `signIn` (acts): {service}, on a machine.
    'accounts.sign-in': (call, mine) =>
        given(call, ['account', 'on']) && mine(text(call, 'on'))
            ? on('accounts.sign-in', text(call, 'on'), 'yes', { service: text(call, 'account') })
            : undefined,
    // value: extensions/awake/contract/awake.ts, `keep` and `off` (acts): {for}, on this Mac alone.
    'awake.keep': (call, mine) =>
        given(call, ['device', 'for']) &&
        TERMS.some(([term]) => term === text(call, 'for')) &&
        mine(text(call, 'device'))
            ? whole('This Mac stays awake', 'awake.keep', 'yes', { for: text(call, 'for') })
            : undefined,
    'awake.off': (call, mine) =>
        given(call, ['device']) && mine(text(call, 'device'))
            ? whole('This Mac may sleep again', 'awake.off', 'yes')
            : undefined,
    // value: core/engine/device/contract/device.ts, `forget` (confirm, names `device`): {device}.
    'devices.forget': (call) =>
        given(call, ['device']) ? on('devices.forget', text(call, 'device'), 'typed') : undefined,
    // value: core/machine/image/contract/images.ts, `update` (acts): {image}, made on nothing named.
    'images.update': (call) =>
        given(call, ['image'])
            ? [
                  {
                      call: 'images.update',
                      input: { image: text(call, 'image') },
                      said: text(call, 'image'),
                      target: '',
                      word: 'yes',
                  },
              ]
            : undefined,
    // value: core/machine/machinefile/contract/machinefile.ts, `apply` (confirm): {seen}, on a machine, the file it
    // value: follows. A picked plan carries the same ordered only list, and removal requires a typed name.
    'machinefile.apply': applying,
    // value: core/machine/machinefile/contract/machinefile.ts, `follow` (acts): {machinefile}, on a machine.
    'machinefile.follow': (call, mine) =>
        given(call, ['machine', 'machinefile']) && mine(text(call, 'machine'))
            ? on('machinefile.follow', text(call, 'machine'), 'yes', {
                  machinefile: text(call, 'machinefile'),
              })
            : undefined,
    'machines.delete': single('name', 'typed'),
    'machines.keep': single('machine', 'yes'),
    'machines.restart': single('name', 'yes'),
    'machines.start': single('name', 'yes'),
    // value: core/machine/machine/contract/machines.ts, `stop` (confirm): {machine}, one asking per machine.
    'machines.stop': (call, mine) =>
        given(call, ['names']) && list(call, 'names').every(mine)
            ? list(call, 'names').flatMap((name) => on('machines.stop', name, 'yes'))
            : undefined,
    // value: core/engine/engine/contract/operations.ts, `operationsCancelOf` (confirm): {id}.
    'operations.cancel': (call) =>
        given(call, ['id'])
            ? [
                  {
                      call: 'operations.cancel',
                      input: { id: text(call, 'id') },
                      said: text(call, 'id'),
                      whole: 'Creation cancelled',
                      target: '',
                      word: 'yes',
                  },
              ]
            : undefined,
    // value: extensions/servers/contract/servers.ts, `enable` (confirm, by the name of the machine): on a machine.
    'servers.enable': (call, mine) =>
        given(call, ['machine']) && mine(text(call, 'machine'))
            ? on('servers.enable', text(call, 'machine'), 'typed').map((one) => ({
                  ...one,
                  whole: `${one.said} is a server`,
              }))
            : undefined,
    'settings.set': setting,
    'settings.unset': setting,
    'settings.refresh': (call, mine) =>
        given(call, ['machine', 'name']) &&
        (mine(text(call, 'machine')) || text(call, 'machine') === 'This Mac')
            ? on(call.name, text(call, 'machine'), 'yes', { name: text(call, 'name') })
            : undefined,
    'checks.run': (call, mine) =>
        text(call, 'machine') === 'this-mac'
            ? direct(
                  { ...call, inputs: { ...call.inputs, machine: 'This Mac' } },
                  call.inputs.only === undefined ? ['machine'] : ['machine', 'only'],
              )
            : mine(text(call, 'machine')) || text(call, 'machine') === 'This Mac'
              ? direct(call, call.inputs.only === undefined ? ['machine'] : ['machine', 'only'])
              : undefined,
    'devices.link': (call) => direct(call, ['name'], 'yes'),
    'devices.reach': (call) => direct(call, ['device']),
    'rules.choose': (call, mine) =>
        mine(text(call, 'machine')) &&
        ['difference', 'security', 'accounts'].includes(text(call, 'rule')) &&
        ['on', 'off', 'inherit'].includes(text(call, 'choice'))
            ? direct(call, ['rule', 'machine', 'choice'], 'yes')
            : undefined,
    'rules.enable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule'))
            ? direct(call, ['rule'], call.ruleNeedsYes ? 'yes' : 'none')
            : undefined,
    'rules.disable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule')) ? direct(call, ['rule'], 'yes') : undefined,
    'upkeep.set': (call) => direct(call, ['at']),
};

// value: what a need's own call names, for the live line: its machine, its device, or its id.
const NAMED = ['on', 'name', 'machine', 'device', 'machines', 'names'] as const;

// invariant: needs.fix takes only the engine's need ID. Creation stays local and Machinefiles use exact seat IDs.
export function wiredOf(call: Call, known: Known): readonly Asking[] | undefined {
    if (!verified(call, known)) {
        return undefined;
    }
    if (call.name === 'machines.rebuild') {
        return undefined;
    }
    const need = text(call, 'need');
    if (need !== '') {
        const key = NAMED.find((one) => text(call, one) !== '');
        return [
            {
                call: 'needs.fix',
                input: { id: need },
                said: key === undefined ? need : text(call, key),
                target: '',
                word: 'yes',
            },
        ];
    }
    if (call.name === 'machines.create') {
        return creating(call, known, given);
    }
    return Object.hasOwn(WIRED, call.name)
        ? WIRED[call.name]?.(call, targetsOf(known).forCall(call))
        : undefined;
}
