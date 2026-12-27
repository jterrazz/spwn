export type Role = 'command line' | 'engine';

// invariant: the engine's own words open the engine, and nothing a person may type does: `internal` first, `connect`
// alone, and the one question sudo asks it to put to the owner, known by the system's own rule. Every other word is a
// person's, no word at all and `devices key` among them, which both programs answer today.
export async function roleOf(words: readonly string[]): Promise<Role> {
    const [first = '', ...rest] = words;
    if (first === 'internal' || (first === 'connect' && rest.length === 0)) {
        return 'engine';
    }
    if (rest.length > 0 || !first.includes(' ')) {
        return 'command line';
    }
    const { asksRoot } = await import('../../../../packages/core/engine/system/composition.ts');
    return asksRoot(first) ? 'engine' : 'command line';
}
