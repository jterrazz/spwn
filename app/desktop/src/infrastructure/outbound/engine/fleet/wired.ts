import type { Call } from '../../../../application/fleet/model.ts';
import type { SettingLevel } from '../../../../application/fleet/scope.ts';
import type { Mine } from './placed.ts';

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

const text = (call: Call, key: string): string => {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
};

const list = (call: Call, key: string): readonly string[] => {
    const value = call.inputs[key];
    return typeof value === 'string' ? [value] : (value ?? []);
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

// invariant: an apply is carried only with the digest of the plan its confirmation drew, one per machine in their
// invariant: order, which the fleet's `shown` writes from the view the act was said from and nothing else does; with
// invariant: no digest, or not one per machine, it is not carried, since the engine would run a plan nobody saw.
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

// value: each act the window forms that a contract of the engine carries, mapped from the window's inputs to
// value: that contract's (cited by its file under core/ and extensions/). A `confirm` contract that names what it
// value: destroys takes that name typed; every other takes the yes.
const WIRED: Readonly<Record<string, (call: Call, mine: Mine) => readonly Asking[] | undefined>> = {
    // value: extensions/accounts/contract/signins.ts, `signIn` (acts): {service}, on a machine.
    'accounts.sign-in': (call, mine) =>
        given(call, ['account', 'on']) && mine(text(call, 'on'))
            ? on('accounts.sign-in', text(call, 'on'), 'yes', { service: text(call, 'account') })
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
    // value: core/machine/machine/contract/machines.ts, `remove` (confirm, names `name`): {name}.
    'machines.delete': (call, mine) =>
        given(call, ['name']) && mine(text(call, 'name'))
            ? on('machines.delete', text(call, 'name'), 'typed')
            : undefined,
    // value: core/machine/machine/contract/machines.ts, `restart` (confirm): {machine}.
    'machines.restart': (call, mine) =>
        given(call, ['name']) && mine(text(call, 'name'))
            ? on('machines.restart', text(call, 'name'), 'yes')
            : undefined,
    // value: core/machine/machine/contract/machines.ts, `start` (acts): {name}.
    'machines.start': (call, mine) =>
        given(call, ['name']) && mine(text(call, 'name'))
            ? on('machines.start', text(call, 'name'), 'yes')
            : undefined,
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
                      target: '',
                      word: 'yes',
                  },
              ]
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
    'rules.enable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule')) ? direct(call, ['rule']) : undefined,
    'rules.disable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule')) ? direct(call, ['rule'], 'yes') : undefined,
    'upkeep.set': (call) => direct(call, ['at']),
};

// value: what a need's own call names, for the live line: its machine, its device, or its id.
const NAMED = ['on', 'name', 'machine', 'device', 'machines', 'names'] as const;

// invariant: an act is asked only as its contract declares it: each input under the contract's name, what it is made
// on as its target, a machine of this device when it is made on a machine, and nothing the contract does not declare; a form the contract cannot carry answers none, and is
// never asked. A call that meets a need read on this Mac is asked as `needs.fix` by the need's id alone
// (core/engine/findings/contract/findings.ts, `fixing`): the engine runs the call the need holds, never one the window
// wrote.
export function wiredOf(call: Call, mine: Mine): readonly Asking[] | undefined {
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
    return Object.hasOwn(WIRED, call.name) ? WIRED[call.name]?.(call, mine) : undefined;
}
