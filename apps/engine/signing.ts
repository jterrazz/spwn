// value: the sign-in a machine waits for a person at, one at a time on each.
export function signing(machine: string): string {
    return `sign-in:${machine}`;
}
