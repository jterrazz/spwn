// value: the calls a ledger holds apart from the list compared: the lines of `untranslated.txt` that drop a call by a
// decision, the rows of "The calls the port adds", and the calls the program's bricks publish, the port's list when
// none are handed.
export type Apart = {
    readonly added?: ReadonlySet<string>;
    readonly dropped?: ReadonlySet<string>;
    readonly program?: readonly string[];
};

function staleOf(
    verb: string,
    lines: ReadonlySet<string>,
    composed: ReadonlySet<string>,
    declared: ReadonlySet<string>,
): readonly string[] {
    return [...lines]
        .filter((call) => declared.has(call) || !composed.has(call))
        .map((call) =>
            declared.has(call)
                ? `untranslated.txt ${verb} ${call}, which the port declares: the line is stale`
                : `untranslated.txt ${verb} ${call}, which the oracle does not compose`,
        );
}

// invariant: a row of "The calls the port adds" is stale once the oracle composes its call, or once the program
// publishes it no more, a typo included.
function addedStale(
    added: ReadonlySet<string>,
    composed: ReadonlySet<string>,
    published: ReadonlySet<string>,
): readonly string[] {
    return [...added].flatMap((call) => [
        ...(composed.has(call)
            ? [`divergences.md adds ${call}, which the oracle composes: the row is stale`]
            : []),
        ...(published.has(call)
            ? []
            : [`divergences.md adds ${call}, which the port does not declare: the row is stale`]),
    ]);
}

// invariant: the calls compared are those the oracle composes and the port declares; a call the port declares that
// the oracle does not compose differs unless a row of "The calls the port adds" names it; a call the oracle composes
// that the port does not declare passes only by a line `call::<name>` the port owes or drops by a decision, held
// apart, never both; a line for a call the oracle does not compose is stale, and so is a dropped line for a call the
// port declares; an owed line for a call the port declares holds while it is compared on refusals alone (`lines.ts`,
// `owedAnswered`).
export function listed(
    oracle: readonly string[],
    port: readonly string[],
    owed: ReadonlySet<string>,
    apart: Apart = {},
): { readonly compared: readonly string[]; readonly differences: readonly string[] } {
    const { added = new Set<string>(), dropped = new Set<string>() } = apart;
    const composed = new Set(oracle);
    const declared = new Set(port);
    return {
        compared: oracle.filter((call) => declared.has(call)),
        differences: [
            ...addedStale(added, composed, new Set(apart.program ?? port)),
            ...port
                .filter((call) => !composed.has(call) && !added.has(call))
                .map((call) => `the port declares ${call}, which the oracle does not compose`),
            ...oracle
                .filter((call) => !declared.has(call) && !owed.has(call) && !dropped.has(call))
                .map(
                    (call) =>
                        `the port does not declare ${call}, and no line of untranslated.txt owes it`,
                ),
            ...[...owed]
                .filter((call) => dropped.has(call))
                .map((call) => `untranslated.txt both owes and drops ${call}`),
            ...staleOf('owes', owed, composed, new Set()),
            ...staleOf('drops', dropped, composed, declared),
        ],
    };
}
