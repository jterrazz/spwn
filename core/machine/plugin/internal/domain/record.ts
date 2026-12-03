// value: what one install of a plugin's app holds on a machine, written whole before its manager runs: every name its
// method asks of the manager, and those of them the machine did not hold before, which are the only ones a removal
// may take.
export type Record = {
    readonly plugin: string;
    readonly names: readonly string[];
    readonly added: readonly string[];
};

// invariant: an install taken again over its own record, once the owner named its plugin again, keeps every name of
// both and all either added: what the first added stays the install's to take back.
export function again(record: Record, begun: Record): Record {
    return {
        added: [...new Set([...record.added, ...begun.added])],
        names: [...new Set([...record.names, ...begun.names])],
        plugin: record.plugin,
    };
}

// invariant: a name the machine held as the install is planned, the owner's or another app's, is never one it added.
export function begin(
    plugin: string,
    names: readonly string[],
    held: (name: string) => boolean,
): Record {
    return { added: names.filter((name) => !held(name)), names: [...names], plugin };
}

// invariant: a record is kept unless its run failed whole uninterrupted; a run cut short may have added any name.
export function settled(failed: boolean, interrupted: boolean): boolean {
    return !failed || interrupted;
}

// invariant: a removal takes only what the record's install added, and of that none that another record still holds,
// whatever it added.
export function removal(record: Record, others: readonly Record[]): readonly string[] {
    return record.added.filter(
        (name) =>
            !others.some((other) => other.plugin !== record.plugin && other.names.includes(name)),
    );
}

// invariant: after its manager ran, a record keeps of what it added only what the machine holds now.
export function kept(record: Record, held: (name: string) => boolean): Record {
    return { added: record.added.filter(held), names: [...record.names], plugin: record.plugin };
}
