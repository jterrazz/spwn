// value: a file's text as the proof sums it, whichever engine wrote it: a lock that holds a process number alone is
// written `<pid>`, and a lock that holds nothing stays empty; an engine's log has each line's leading time written
// `<time>` and each process number `<pid>`, since neither is the engine's to repeat.
export function unvarying(path: string, text: string): string {
    if (path.endsWith('engine.log')) {
        return text
            .replaceAll(/^\d{4}-\d\d-\d\dT[\d:]+Z/gmu, '<time>')
            .replaceAll(/pid \d+/gu, 'pid <pid>');
    }
    return path.endsWith('.lock') && /^\d+\n?$/u.test(text) ? '<pid>' : text;
}
