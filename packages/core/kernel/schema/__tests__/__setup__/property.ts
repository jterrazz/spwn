import type { Property } from '../../schema.ts';
import { recipes } from './recipes.ts';

export function property(path: string): Property {
    const found = recipes.properties().find((one) => one.path === path);
    if (found === undefined) {
        throw new TypeError(`no property ${path}`);
    }
    return found;
}
