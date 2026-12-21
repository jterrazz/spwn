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
              ...(typeof cores === 'number' && Number.isSafeInteger(cores) && cores > 0
                  ? { cores }
                  : {}),
              ...(typeof memoryBytes === 'number' &&
              Number.isSafeInteger(memoryBytes) &&
              memoryBytes > 0
                  ? { memoryBytes }
                  : {}),
              ...(typeof uptimeSeconds === 'number' &&
              Number.isSafeInteger(uptimeSeconds) &&
              uptimeSeconds >= 0
                  ? { uptimeSeconds }
                  : {}),
          };
}
