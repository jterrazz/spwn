// value: the text of a draft in this window. These operations need neither a path nor a running engine.
export interface Documents {
    readonly read: (text: string) => unknown;
    readonly same: (a: unknown, b: unknown) => boolean;
    readonly edit: (text: string | undefined, next: Readonly<Record<string, unknown>>) => string;
}
