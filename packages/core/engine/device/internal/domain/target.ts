import { badTarget, doorClosed } from '../../contract/modes.ts';

const label = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/u;

export function destination(value: unknown, expected?: string): string {
    if (value === undefined || value === null || value === '') {
        throw doorClosed.of('device-target');
    }
    if (
        typeof value !== 'string' ||
        value.length > 253 ||
        !value.split('.').every((part) => label.test(part))
    ) {
        throw badTarget.of('device-target');
    }
    if (expected !== undefined && expected !== value) {
        throw doorClosed.of('device-target');
    }
    return value;
}
