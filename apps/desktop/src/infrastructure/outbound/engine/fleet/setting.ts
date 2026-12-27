import type { Call } from '../../../../application/fleet/model.ts';
import type { SettingLevel } from '../../../../application/fleet/scope.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { given, on } from './asking.ts';
import type { Asking } from './asking.ts';
import type { Mine } from './placed.ts';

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

// value: a setting written or taken back at one level: one machine, this Mac and its machines, or all.
export function setting(call: Call, mine: Mine): readonly Asking[] | undefined {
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
