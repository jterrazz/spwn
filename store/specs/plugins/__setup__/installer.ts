import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function installer(
    name: string,
    method: undefined | { readonly from?: string; readonly run?: string },
): string {
    if (method?.from === undefined) {
        return method?.run ?? '';
    }
    if (!/^scripts\/install(?:-(?:linux|debian|macos))?\.sh$/u.test(method.from)) {
        throw new Error(`${name}: unexpected installer path`);
    }
    return readFileSync(
        join(import.meta.dir, '../../../machines/plugins', name, method.from),
        'utf8',
    );
}
