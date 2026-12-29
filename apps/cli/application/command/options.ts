// value: the words before a lone `--`, where the command's options are, and the rest from that `--` on.
// invariant: every word of the other program belongs to it, even when it spells an option of this one.
export function flagged(
    args: readonly string[],
): readonly [flags: readonly string[], words: readonly string[]] {
    const at = args.indexOf('--');
    return at === -1 ? [args, []] : [args.slice(0, at), args.slice(at)];
}

export function asksHelp(args: readonly string[]): boolean {
    const [flags] = flagged(args);
    return flags.some((word) => word === '--help' || word === '-h');
}

export function given(args: readonly string[], option: string): boolean {
    const [flags] = flagged(args);
    return flags.some((word) => word === `--${option}` || word.startsWith(`--${option}=`));
}

export function withOption(
    args: readonly string[],
    ...option: readonly string[]
): readonly string[] {
    const [flags, words] = flagged(args);
    return [...flags, ...option, ...words];
}

// value: the option every command takes that picks the output, and no call reads.
const asData = '--json';

export function requested(typed: readonly string[]) {
    const [flags, words] = flagged(typed);
    return flags.includes(asData)
        ? { data: true, args: [...flags.filter((word) => word !== asData), ...words] }
        : { data: false, args: typed };
}
