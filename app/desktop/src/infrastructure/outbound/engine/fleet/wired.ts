import type { Call } from '../../../../application/fleet/model.ts';
import { mineOf } from './placed.ts';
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
    readonly word: 'typed' | 'yes';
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

// invariant: a setting is carried for one machine of this device; `all` names a level, never a machine.
const level = (call: Call, mine: Mine): boolean =>
    text(call, 'for') !== 'all' && mine(text(call, 'for'));

// invariant: an apply is carried only with the digest of the plan its confirmation drew, one per machine in their
// invariant: order, which the fleet's `shown` writes from the view the act was said from and nothing else does; with
// invariant: no digest, or not one per machine, it is not carried, since the engine would run a plan nobody saw.
function applying(call: Call, mine: Mine): readonly Asking[] | undefined {
    const [machines, seen] = [list(call, 'machines'), list(call, 'seen')];
    return given(call, ['machines', 'seen']) &&
        seen.length === machines.length &&
        machines.every(mine)
        ? machines.flatMap((machine, index) =>
              on('machinefile.apply', machine, 'yes', { seen: seen[index] ?? '' }),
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
    // value: follows. Its picks have no input.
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
    // value: core/machine/setting/contract/settings.ts, `set` (acts): {name, value}, on one machine; the levels All
    // value: machines, a device, and a device with its machines have no input.
    'settings.set': (call, mine) =>
        given(call, ['for', 'name', 'value'], ['bare']) && level(call, mine)
            ? on('settings.set', text(call, 'for'), 'yes', {
                  name: text(call, 'name'),
                  value: text(call, 'value'),
              }).map((asking) => ({
                  ...asking,
                  whole: `${text(call, 'name')} set on ${asking.target}`,
              }))
            : undefined,
    // value: core/machine/setting/contract/settings.ts, `unset` (confirm): {name}, on one machine.
    'settings.unset': (call, mine) =>
        given(call, ['for', 'name']) && level(call, mine)
            ? on('settings.unset', text(call, 'for'), 'yes', { name: text(call, 'name') }).map(
                  (asking) => ({
                      ...asking,
                      whole: `${text(call, 'name')} removed for ${asking.target}`,
                  }),
              )
            : undefined,
};

function counted(call: Call, names: readonly string[]): boolean {
    return (
        names.length <= 3 &&
        String(names.length) === call.inputs.count &&
        names[0] === call.inputs.name &&
        new Set(names).size === names.length
    );
}

// invariant: machines.create takes a new name and one origin, on the local engine with no target.
function creating(call: Call, known: Known): readonly Asking[] | undefined {
    const here = known.devices?.find((one) => one.local);
    const names = list(call, 'names');
    const key = call.inputs.image === undefined ? 'from' : 'image';
    if (
        !given(call, ['count', key, 'name', 'names', 'on']) ||
        here === undefined ||
        here.id !== call.inputs.on ||
        here.reach !== 'ok' ||
        !counted(call, names) ||
        typeof call.inputs[key] !== 'string'
    ) {
        return undefined;
    }
    return names.map((name) => ({
        call: call.name,
        input: { [key]: text(call, key), name },
        said: name,
        target: '',
        word: 'yes',
    }));
}

// value: what a need's own call names, for the live line: its machine, its device, or its id.
const NAMED = ['on', 'name', 'machine', 'device', 'machines', 'names'] as const;

// invariant: an act is asked only as its contract declares it: each input under the contract's name, what it is made
// on as its target, a machine of this device when it is made on a machine, and nothing the contract does not declare; a form the contract cannot carry answers none, and is
// never asked. A call that meets a need read on this Mac is asked as `needs.fix` by the need's id alone
// (core/engine/findings/contract/findings.ts, `fixing`): the engine runs the call the need holds, never one the window
// wrote.
export function wiredOf(call: Call, known: Known): readonly Asking[] | undefined {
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
        return creating(call, known);
    }
    return Object.hasOwn(WIRED, call.name) ? WIRED[call.name]?.(call, mineOf(known)) : undefined;
}
