// value: the services whose own name is not its key with a capital.
const SPELLED: Readonly<Record<string, string>> = {
    github: 'GitHub',
    gh: 'GitHub',
    helpdesk: 'Help desk',
    npm: 'npm',
};

// value: a service as its makers write it, from the key a job or a check gives it.
export function serviceOf(key: string): string {
    if (Object.hasOwn(SPELLED, key)) {
        return SPELLED[key] ?? key;
    }
    const words = key.replaceAll(/[-_]+/gu, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}
