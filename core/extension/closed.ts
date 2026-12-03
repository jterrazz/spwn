// invariant: a maker of the API reads the fields it names and no other: a field it does not name is refused in a
// sentence that says the maker, the field and the fields it takes, so a misspelt field never reads as an absent one.
export function closed(
    maker: string,
    what: string,
    given: object,
    fields: readonly string[],
): void {
    const unknown = Object.keys(given).filter((field) => !fields.includes(field));
    if (unknown.length > 0) {
        const named = unknown.map((field) => `\`${field}\``).join(', ');
        throw new TypeError(
            `${maker}: ${named} ${unknown.length === 1 ? 'is no field' : 'are no fields'} of ${what}; it takes ${fields.join(', ')}`,
        );
    }
}
