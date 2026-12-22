// invariant: what is told is told again only once it changed: a document the same as the last told, written as JSON,
// is told nothing (E2E-FIX-A #22).
export function changedOnly<Told>(heard: (told: Told) => void): (told: Told) => boolean {
    let last: string | undefined;
    return (told) => {
        const said = JSON.stringify(told);
        if (said !== last) {
            last = said;
            heard(told);
            return true;
        }
        return false;
    };
}
