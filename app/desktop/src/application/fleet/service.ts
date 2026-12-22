import { serviceName } from './said.ts';

// value: the services whose own name is not its key with a capital.
const SPELLED: Readonly<Record<string, string>> = {
    helpdesk: 'Help desk',
    npm: 'npm',
};

// value: a service as its makers write it, from the key a job or a check gives it.
export function serviceOf(key: string): string {
    const known = Object.hasOwn(SPELLED, key) ? SPELLED[key] : serviceName(key);
    if (known !== undefined && (known !== key || Object.hasOwn(SPELLED, key))) {
        return known;
    }
    const words = key.replaceAll(/[-_]+/gu, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}
