import type { Fleet } from '../../../src/application/fleet/gateway.ts';
import { servedOf } from '../../../src/application/fleet/read.ts';
import { rowsOf } from '../../../src/infrastructure/outbound/engine/fleet/rows.ts';

const PLUGIN = '@spwn/hushlogin';

// value: the row an engine gives of a plugin whose one file a person deleted, or changed, in the engine's words
// value: (core/machine/plugin/internal/application/handmade.ts).
const MADE = {
    changed: {
        fix: 'Move it away, then install again',
        state: 'changed',
        why: '~/.hushlogin changed by hand, so a removal leaves it',
    },
    gone: {
        fix: 'Install the plugin again',
        state: 'gone',
        why: 'its file is gone, ~/.hushlogin',
    },
};

/** A fleet whose Machinefiles name one more plugin, whose file a person deleted (`gone`) or changed. */
export function handmade(fleet: Fleet, state: string): Fleet {
    const row = {
        handmade: state === 'gone' ? MADE.gone : MADE.changed,
        item: PLUGIN,
        kind: 'item',
        state: 'present',
    };
    return {
        ...fleet,
        machinefile: (machine) => (heard) =>
            fleet.machinefile(machine)((read) => {
                const held = read.kind === 'read' ? (servedOf(read.value.checks) ?? []) : [];
                const at = held[0]?.at ?? 0;
                const more = servedOf(rowsOf({ files: [{ rows: [row] }] }, at).checks) ?? [];
                heard(
                    read.kind === 'read'
                        ? { ...read, value: { ...read.value, checks: [...held, ...more] } }
                        : read,
                );
            }),
    };
}
