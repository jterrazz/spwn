import type { BackgroundJob } from '../../../../application/fleet/exposed.ts';
import type { Hypervisor, ThisDevice } from '../../../../application/fleet/model.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: the hypervisor as hypervisor.show answers it (core/machine/hypervisor/contract/show.ts, `Shown`): its name,
// value: its trust, and its version only when the engine says one.
export function hypervisorOf(answer: unknown): Hypervisor | undefined {
    const [name, trust] = [textOf(answer, 'name'), textOf(answer, 'trust')];
    if (name === undefined || trust === undefined) {
        return undefined;
    }
    const version = isObject(answer) ? answer.version : undefined;
    if (version !== undefined && typeof version !== 'string') {
        return undefined;
    }
    return version === undefined ? { name, trust } : { name, trust, version };
}

function valid(value: unknown, minimum = 1): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

// value: this device as devices.show answers it with no device named (core/engine/device/contract/device.ts, `Shown`):
// value: its fingerprint and its channels; an answer about another device is not this device's.
export function thisDeviceOf(answer: unknown): ThisDevice | undefined {
    const fingerprint = textOf(answer, 'fingerprint');
    const channels = everyOf(isObject(answer) ? answer.channels : undefined, (one) =>
        typeof one === 'string' ? one : undefined,
    );
    if (!isObject(answer) || answer.this !== true || fingerprint === undefined) {
        return undefined;
    }
    const { chip, cores, memoryBytes, uptimeSeconds } = answer;
    return channels === undefined
        ? undefined
        : {
              channels,
              fingerprint,
              ...(typeof chip === 'string' && chip.trim() !== '' ? { chip } : {}),
              ...(valid(cores) ? { cores } : {}),
              ...(valid(memoryBytes) ? { memoryBytes } : {}),
              ...(valid(uptimeSeconds, 0) ? { uptimeSeconds } : {}),
          };
}

export function jobsOf(answer: unknown): readonly BackgroundJob[] | undefined {
    const visible = everyOf(isObject(answer) ? answer.automations : undefined, (one) => {
        const name = textOf(one, 'label');
        const group = textOf(one, 'group');
        const run = textOf(one, 'run');
        if (name === undefined || group === undefined || run === undefined) {
            return;
        }
        return {
            name,
            state:
                group === 'failing'
                    ? 'Last run failed'
                    : group === 'orphan'
                      ? 'Program missing'
                      : run,
        };
    });
    const folded = everyOf(isObject(answer) ? answer.folded : undefined, (one) => {
        const name = textOf(one, 'group');
        const count =
            isObject(one) &&
            typeof one.jobs === 'number' &&
            Number.isSafeInteger(one.jobs) &&
            one.jobs >= 0
                ? one.jobs
                : undefined;
        return name !== undefined && count !== undefined
            ? { name, state: String(count) }
            : undefined;
    });
    return visible && folded ? [...visible, ...folded] : undefined;
}
