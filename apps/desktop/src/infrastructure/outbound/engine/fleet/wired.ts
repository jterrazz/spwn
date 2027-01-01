import { TERMS } from '../../../../application/fleet/held.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { list, text } from '../../../../application/fleet/viewed.ts';
import { given, on, whole } from './asking.ts';
import type { Asking } from './asking.ts';
import { creating } from './creating.ts';
import { targetsOf, verified } from './placed.ts';
import type { Known, Mine } from './placed.ts';
import { isSeated, seatedOf } from './seated.ts';
import { setting } from './setting.ts';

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

// value: the same askings, each with the sentence it ends in: what changed is said, never the inputs of its call.
const ending = (
    askings: readonly Asking[] | undefined,
    ends: string,
): readonly Asking[] | undefined => askings?.map((one) => ({ ...one, whole: ends }));

function chosen(call: Call): string {
    const [choice, machine] = [text(call, 'choice'), text(call, 'machine')];
    return choice === 'inherit'
        ? `${machine} follows the fleet default for this rule`
        : `Rule turned ${choice} for ${machine}`;
}

// value: one check asked by its id, and said by the name its owner reads.
function looking(call: Call): readonly Asking[] | undefined {
    if (call.inputs.only === undefined) {
        return direct(call, ['machine']);
    }
    const name = call.windowCheck ?? text(call, 'only');
    return direct(call, ['machine', 'only'])?.map((one) => ({
        ...one,
        said: `${text(call, 'machine')} ${name}`,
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

const VALUES = ['image', 'extends', 'cpus', 'memory', 'disk', 'own', 'seen'] as const;

// invariant: a change names the text it was read from, so none can be made blind over what somebody wrote since.
function changing(call: Call): readonly Asking[] | undefined {
    if (!given(call, ['name', 'seen'], ['add', 'drop', ...VALUES])) {
        return undefined;
    }
    const lists = (['add', 'drop'] as const)
        .map((key) => [key, list(call, key)] as const)
        .filter(([, names]) => names.length > 0);
    const values = VALUES.map((key) => [key, text(call, key)] as const).filter(
        ([, value]) => value !== '',
    );
    return [
        {
            call: call.name,
            input: { name: text(call, 'name'), ...Object.fromEntries(values) },
            lists: Object.fromEntries(lists),
            said: text(call, 'name'),
            target: '',
            word: 'yes',
        },
    ];
}

// invariant: a file is made whole, of the text and the mark its plan was shown with.
function making(call: Call): readonly Asking[] | undefined {
    const name = text(call, 'name');
    const keys = ['kind', 'name', 'seen', 'text'].filter((key) => text(call, key) !== '');
    return given(call, ['kind', 'name', 'text'], ['seen'])
        ? [
              {
                  call: call.name,
                  input: Object.fromEntries(keys.map((key) => [key, text(call, key)])),
                  said: name,
                  target: '',
                  word: 'yes',
              },
          ]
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
    // value: packages/extensions/machines/accounts/contract/signins.ts, `signIn` (acts): {service}, on a machine.
    'accounts.sign-in': (call, mine) =>
        given(call, ['account', 'on']) && mine(text(call, 'on'))
            ? on('accounts.sign-in', text(call, 'on'), 'yes', { service: text(call, 'account') })
            : undefined,
    // value: packages/extensions/machines/awake/contract/awake.ts, `keep` and `off` (acts): {for}, on this Mac alone.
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
    // value: packages/core/engine/device/contract/device.ts, `forget` (confirm, names `device`): {device}.
    'devices.forget': (call) =>
        given(call, ['device']) ? on('devices.forget', text(call, 'device'), 'typed') : undefined,
    // value: packages/core/machine/image/contract/images.ts, `remove` (confirm, names `image`): {image}.
    'images.delete': (call) =>
        given(call, ['image']) ? on('images.delete', text(call, 'image'), 'typed') : undefined,
    // value: packages/core/machine/image/contract/images.ts, `update` (acts): {image}, made on nothing named, or on the image
    // value: whose name was typed for the doubt of its question.
    'images.update': (call) =>
        given(call, ['image'])
            ? [
                  {
                      call: 'images.update',
                      input: { image: text(call, 'image') },
                      said: text(call, 'image'),
                      ...(call.shown?.mark === undefined
                          ? { target: '', word: 'yes' }
                          : { target: text(call, 'image'), word: 'typed' }),
                  },
              ]
            : undefined,
    // value: packages/primitives/library/contract, `library.change` (confirm): {name} and what it changes, made on nothing
    // value: named. What it adds and drops are lists.
    'library.change': changing,
    // value: packages/primitives/library/contract, `library.new` (plans): {kind, name, text}, and {seen} to write it.
    'library.new': making,
    // value: packages/core/machine/machinefile/contract/machinefile.ts, `apply` (confirm): {seen}, on a machine, the file it
    // value: follows. A picked plan carries the same ordered only list, and removal requires a typed name.
    'machinefile.apply': applying,
    // value: packages/core/machine/machinefile/contract/machinefile.ts, `follow` (acts): {machinefile}, on a machine.
    'machinefile.follow': (call, mine) =>
        given(call, ['machine', 'machinefile']) && mine(text(call, 'machine'))
            ? on('machinefile.follow', text(call, 'machine'), 'yes', {
                  machinefile: text(call, 'machinefile'),
              })
            : undefined,
    'machines.delete': single('name', 'typed'),
    // value: packages/core/machine/machine/contract/machines.ts, `edit` (plans): {name}, on a machine; the window asks no size.
    'machines.edit': (call, mine) =>
        given(call, ['machine', 'name']) && mine(text(call, 'machine'))
            ? ending(
                  on(call.name, text(call, 'machine'), 'yes', { name: text(call, 'name') }),
                  `Renamed to ${text(call, 'name')}`,
              )
            : undefined,
    // value: packages/primitives/library/contract, `sources.remove` (confirm): {name}.
    'sources.remove': (call) => ending(direct(call, ['name'], 'yes'), 'Folder closed'),
    // value: packages/primitives/library/contract, `sources.update` (plans): {name}, made on nothing named.
    'sources.update': (call) =>
        ending(direct(call, ['name'], 'yes'), `Updated ${text(call, 'name')}`),
    'machines.keep': single('machine', 'yes'),
    'machines.restart': single('name', 'yes'),
    'machines.start': single('name', 'yes'),
    // value: packages/core/machine/machine/contract/machines.ts, `stop` (confirm): {machine}, one asking per machine.
    'machines.stop': (call, mine) =>
        given(call, ['names']) && list(call, 'names').every(mine)
            ? list(call, 'names').flatMap((name) => on('machines.stop', name, 'yes'))
            : undefined,
    // value: packages/core/engine/engine/contract/operations.ts, `operationsCancelOf` (confirm): {id}.
    'operations.cancel': (call) =>
        given(call, ['id'])
            ? [
                  {
                      call: 'operations.cancel',
                      input: { id: text(call, 'id') },
                      said: text(call, 'id'),
                      whole: 'Cancelled',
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
            ? ending(
                  on(call.name, text(call, 'machine'), 'yes', { name: text(call, 'name') }),
                  `Refreshed ${text(call, 'name')} on ${text(call, 'machine')}`,
              )
            : undefined,
    'checks.run': (call, mine) =>
        text(call, 'machine') === 'this-mac'
            ? looking({ ...call, inputs: { ...call.inputs, machine: 'This Mac' } })
            : mine(text(call, 'machine')) || text(call, 'machine') === 'This Mac'
              ? looking(call)
              : undefined,
    'devices.link': (call) => direct(call, ['name'], 'yes'),
    'devices.reach': (call) => direct(call, ['device']),
    'rules.choose': (call, mine) =>
        mine(text(call, 'machine')) &&
        ['difference', 'security', 'accounts'].includes(text(call, 'rule')) &&
        ['on', 'off', 'inherit'].includes(text(call, 'choice'))
            ? ending(direct(call, ['rule', 'machine', 'choice'], 'yes'), chosen(call))
            : undefined,
    'rules.enable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule'))
            ? ending(direct(call, ['rule'], call.ruleNeedsYes ? 'yes' : 'none'), 'Rule turned on')
            : undefined,
    'rules.disable': (call) =>
        /^[a-z][a-z-]*$/u.test(text(call, 'rule'))
            ? ending(direct(call, ['rule'], 'yes'), 'Rule turned off')
            : undefined,
    'upkeep.set': (call) =>
        ending(direct(call, ['at']), `Nightly upkeep runs at ${text(call, 'at')}`),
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
    if (isSeated(call)) {
        return seatedOf(call, known);
    }
    if (call.name === 'machines.create') {
        return creating(call, known, given);
    }
    return Object.hasOwn(WIRED, call.name)
        ? WIRED[call.name]?.(call, targetsOf(known).forCall(call))
        : undefined;
}
