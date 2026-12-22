// value: the file a machine follows, and what it says of the extension.
type Followed = { readonly on: boolean; readonly path: string };

// value: what turns an extension on or off on a machine in memory: the file the machine follows, the machine's own
// switch, and the choice made for every machine, each absent until told.
export class Turning {
    everywhere: boolean | undefined;
    file: Followed | undefined;
    own: boolean | undefined;

    // invariant: the file wins, then the switch, then the choice for every machine, then on unless `opt`.
    async on(opt = false): Promise<boolean> {
        return await Promise.resolve(this.file?.on ?? this.own ?? this.everywhere ?? !opt);
    }

    // value: the name of the file that decides, none when no file does.
    async naming(): Promise<string> {
        return await Promise.resolve(this.file?.path ?? '');
    }

    async here(): Promise<boolean> {
        return await Promise.resolve(this.own !== undefined);
    }

    // invariant: a switch is turned only where no file decides.
    async turn(on: boolean): Promise<string> {
        this.own = this.file === undefined ? on : this.own;
        return await this.naming();
    }
}
