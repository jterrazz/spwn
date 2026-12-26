// value: the fields of the values a maker is handed inside its own, each checked as the maker's own are.
export const commandFields: readonly string[] = [
    'call',
    'on',
    'bare',
    'far',
    'plans',
    'confirms',
    'names',
    'fans',
    'watches',
    'terminal',
    'owed',
    'inputs',
    'refuses',
    'question',
];
export const inputFields: readonly string[] = [
    'name',
    'as',
    'of',
    'takes',
    'among',
    'required',
    'many',
    'owed',
    'subject',
    'default',
    'without',
    'shape',
    'grammar',
];
export const questionFields: readonly string[] = ['title', 'detail', 'loses'];
export const checkFields: readonly string[] = ['name', 'read', 'fresh', 'settledBy'];
export const jobFields: readonly string[] = ['name', 'every', 'why', 'acts', 'run'];
export const historyFields: readonly string[] = ['name', 'description', 'keeps', 'owes'];
export const outlineFields: readonly string[] = [
    'kinds',
    'calls',
    'keys',
    'pages',
    'checks',
    'configuration',
    'awaits',
];
export const adminFields: readonly string[] = ['name', 'does', 'undo'];
export const pageFields: readonly string[] = [
    'id',
    'title',
    'icon',
    'order',
    'pattern',
    'answers',
    'acts',
    'blocks',
    'every',
    'code',
    'brief',
    'emptyWhen',
];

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

// invariant: a command is closed with what it holds: its inputs and its question are read as strictly as it is.
export function closedCommand(maker: string, command: object, fields: readonly string[]): void {
    closed(maker, 'a command', command, fields);
    const { inputs, question } = command as {
        readonly inputs?: readonly object[];
        readonly question?: object;
    };
    for (const input of inputs ?? []) {
        closed(maker, 'an input', input, inputFields);
    }
    if (question !== undefined) {
        closed(maker, 'a question', question, questionFields);
    }
}
