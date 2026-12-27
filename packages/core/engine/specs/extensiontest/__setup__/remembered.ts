import type { Extension } from '../../../../extension/extension.ts';

// value: the histories of a machine in memory, each bounded as its extension declared it.
export class Remembered {
    readonly #kept = new Map<string, readonly string[]>();

    async append(of: Extension, history: string, document: string): Promise<void> {
        const declared = (of.histories ?? []).find((one) => one.name === history);
        const most = declared?.keeps ?? Number.MAX_SAFE_INTEGER;
        const kept = [...(this.#kept.get(history) ?? []), document];
        this.#kept.set(history, kept.slice(Math.max(0, kept.length - most)));
        await Promise.resolve();
    }

    async read(history: string): Promise<readonly string[]> {
        return await Promise.resolve([...(this.#kept.get(history) ?? [])]);
    }
}
