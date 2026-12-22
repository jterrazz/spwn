export function repository(text: string) {
    const raw = new TextEncoder().encode(`kind: machinefile\n${text}`);
    return async () => await Promise.resolve([raw, true, 'a'.repeat(40)] as const);
}
