import type { Upheld } from '../../../../extension/machine.ts';

// value: the file a machine follows, and what it says of the extension.
type Followed = { readonly on: boolean; readonly path: string };

// value: what turns an extension on or off on a machine in memory: the file the machine follows, the machine's own
// switch, and the choice made for every machine, each absent until told.
export class Turning {
    everywhere: boolean | undefined;
    file: Followed | undefined;
    own: boolean | undefined;
    // value: how the engine would keep it, a machine that runs and of which nothing was asked until told.
    up: Omit<Upheld, 'asked'> = { next: '', runs: true, why: '', word: '' };

    // value: the machine is stopped, and what the engine says of how it keeps it.
    stopped(up: Partial<Turning['up']> = {}): void {
        this.up = { ...this.up, runs: false, ...up };
    }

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

    // invariant: a machine is kept by its own switch alone, which a keep turns on beside a file that says on, and is said
    // wanted running only while it runs.
    async upheld(opt: boolean | undefined, keep = false): Promise<Upheld> {
        if (keep && this.up.runs) {
            this.up = { ...this.up, word: 'running' };
        }
        const on = await this.on(opt);
        this.own = keep && on ? true : this.own;
        return { ...this.up, asked: on && this.own === true };
    }
}
