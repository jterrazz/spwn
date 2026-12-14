import type { Call } from '../../../application/fleet/model.ts';
import { text } from './operate.ts';

// value: an apply's usual length by what it is asked: a keep has none.
const APPLY: Readonly<Record<string, number>> = { file: 3000, machines: 5800, remove: 1500 };

function applyForm(call: Call): string {
    const asked = ['keep', 'remove', 'machinefile'].find((key) => text(call, key) !== '');
    return asked === 'machinefile' ? 'file' : (asked ?? 'machines');
}

// value: how long each act of the demo usually takes, in milliseconds (demo v9, main.js `A`, each confirmation's
// value: `usual`); an apply is said by what it is asked to do.
const USUAL: Readonly<Record<string, (call: Call) => number | undefined>> = {
    'accounts.sign-in': () => 2500,
    'checks.run': (call) => (text(call, 'only') === '' ? 1500 : 1000),
    'devices.reach': () => 1500,
    'images.update': () => 4000,
    'machinefile.apply': (call) => APPLY[applyForm(call)],
    'machines.backup': () => 4000,
    'machines.delete': () => 2000,
    'machines.rebuild': () => 5100,
    'machines.restart': () => 4500,
    'machines.start': () => 4400,
    'machines.stop': () => 2400,
    'storage.free': () => 3000,
};

export function usualOf(call: Call): number | undefined {
    return USUAL[call.name]?.(call);
}
