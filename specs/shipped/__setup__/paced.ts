import { readFileSync } from 'node:fs';

// invariant: the engine measured is handed the pace of its collector the app hands it, read where the app declares it.
export const paced = (): Readonly<Record<string, string>> => {
    const app = new URL('../../../apps/desktop/native/src/engine_child.rs', import.meta.url);
    const declared = /^pub const COLLECTS: .* = \("(?<name>\w+)", "(?<value>\d+)"\);$/mu;
    const { name, value } = declared.exec(readFileSync(app, 'utf8'))?.groups ?? {};
    if (name === undefined || value === undefined) {
        throw new Error('the app declares no pace for the collector of the engine');
    }
    return { [name]: value };
};
