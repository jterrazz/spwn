import { defineModel } from '../../define.ts';
import type { Invocation } from '../../define.ts';
import { active, compare, disabled, enabled } from '../../program.ts';
import type { Answer } from '../../program.ts';
import { services } from '../../slices.ts';
import type { Services } from '../../slices.ts';

// value: the service a run names, with or without its `.service`, none for a name the machine holds no service by,
// `constructor` and every other name of a record's prototype among them.

function serviceOf(run: Invocation): Services['services'][string] | undefined {
    const named = run.words.unit ?? '';
    const name = named.endsWith('.service') ? named.slice(0, -'.service'.length) : named;
    const known = run.slice(services).read().services;
    return Object.hasOwn(known, name) ? known[name] : undefined;
}

function activity(run: Invocation): Partial<Answer> {
    const service = serviceOf(run);
    if (service === undefined) {
        return { exit: 4, stdout: 'inactive\n' };
    }
    return service.activity === active ? { stdout: `${active}\n` } : { unproven: true };
}

function startup(run: Invocation): Partial<Answer> {
    const service = serviceOf(run);
    if (service === undefined) {
        return { exit: 4, stdout: 'not-found\n' };
    }
    if (service.startup === disabled) {
        return { exit: 1, stdout: `${disabled}\n` };
    }
    return service.startup === enabled ? { stdout: `${enabled}\n` } : { unproven: true };
}

export const program = defineModel({
    claims: [
        { answer: activity, shape: 'is-active <unit>' },
        { answer: startup, shape: 'is-enabled <unit>' },
    ],
    description:
        '`systemctl is-active` and `is-enabled`, as far as a case has said what they respond: a unit is named with or without its `.service`; a service the state knows says its word, `active` and `enabled` exiting 0 and `disabled` exiting 1; a unit the system does not know is `inactive` and `not-found`, each exiting 4. A word no case has said is unproven. What it reads of a machine is every service and its two words.',
    observe: (state) =>
        Object.keys(state.services)
            .toSorted(compare)
            .map(
                (named) =>
                    `${named} ${state.services[named]?.activity ?? ''} ${state.services[named]?.startup ?? ''}`,
            ),
    program: 'systemctl',
    slices: [services],
});
