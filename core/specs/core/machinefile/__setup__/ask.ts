import type { Fleet } from '../../__setup__/machines.ts';

export async function ask(on: Fleet, ...words: string[]) {
    const [exit, out, error] = await on.run(...words);
    if (exit !== 0) {
        throw new Error(error);
    }
    return out;
}
