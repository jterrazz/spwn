// value: what is asked about a guest nothing proves, its disk's size said only when it was read.
export function doubtful(name: string, disk: number): string {
    const size = disk === 0 ? '' : ` of ${disk} GB`;
    return `${name}: the guest there may not be the one Spwn made. It would go for good with its disk${size}`;
}
