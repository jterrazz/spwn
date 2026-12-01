import { active, compare, disabled, enabled, said, unproven } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

function unit(words: Readonly<Record<string, string>>): string {
    const named = words.unit ?? '';
    return named.endsWith('.service') ? named.slice(0, -'.service'.length) : named;
}

const activity: Respond = (state, words) => {
    const service = state.services[unit(words)];
    if (service === undefined) {
        return [said({ exit: 4, stdout: 'inactive\n' }), state];
    }
    return [service.activity === active ? said({ stdout: `${active}\n` }) : unproven, state];
};

const startup: Respond = (state, words) => {
    const service = state.services[unit(words)];
    if (service === undefined) {
        return [said({ exit: 4, stdout: 'not-found\n' }), state];
    }
    if (service.startup === disabled) {
        return [said({ exit: 1, stdout: `${disabled}\n` }), state];
    }
    return [service.startup === enabled ? said({ stdout: `${enabled}\n` }) : unproven, state];
};

// value: `systemctl is-active` and `is-enabled`, as far as a case has said what they answer: a unit is named with or
// without its `.service`; a service the state knows says its word, `active` and `enabled` exiting 0 and `disabled`
// exiting 1; a unit the system does not know is `inactive` and `not-found`, each exiting 4. A word no case has said is
// unproven. What it reads of a machine is every service and its two words.

export function model(): Model {
    return {
        claims: [
            { answer: activity, shape: 'is-active <unit>' },
            { answer: startup, shape: 'is-enabled <unit>' },
        ],
        observe: (state) =>
            Object.keys(state.services)
                .toSorted(compare)
                .map(
                    (named) =>
                        `${named} ${state.services[named]?.activity ?? ''} ${state.services[named]?.startup ?? ''}`,
                ),
        program: 'systemctl',
    };
}
