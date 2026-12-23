import { Mode } from './mode.ts';

// value: the same refusal in other words, declared as the first were.
export class Restated extends Mode {
    constructor(mode: Mode, words: { readonly repair?: string; readonly when?: string }) {
        super({
            code: mode.code,
            resting: mode.resting,
            type: mode.type,
            ...mode.declared,
            ...words,
        });
    }
}
