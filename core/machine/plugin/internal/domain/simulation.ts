// value: what the manager says a removal would take, read as the user first; none for a way that simulates nothing.
export function simulation(given: string, taken: readonly string[]): readonly string[] {
    return given === 'apt' && taken.length > 0 ? ['apt-get', '-s', 'remove', ...taken] : [];
}

// value: what a formula's removal asks Homebrew first, as the user: which formulae and casks the machine holds need
// the formula it takes (`brew uses --installed`); nothing for every other way.
export function users(given: string, taken: readonly string[]): readonly string[] {
    return given === 'formula' && taken.length === 1
        ? ['brew', 'uses', '--installed', ...taken]
        : [];
}

// value: the formulae and casks `brew uses --installed` answered, one a line; a line that is no name, a warning
// Homebrew printed, is none.
export function needing(answered: string): readonly string[] {
    return answered
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => /^[\w@+.-]+$/u.test(line));
}

// invariant: a removal never widens: every program the simulation would remove that is not one of the names is
// named, and one named refuses the removal before anything runs.
export function widened(simulated: string, taken: readonly string[]): readonly string[] {
    const wider: string[] = [];
    for (const line of simulated.split('\n')) {
        const fields = line.split(/\s+/u).filter((one) => one !== '');
        const named = fields[1];
        if (
            fields[0] === 'Remv' &&
            named !== undefined &&
            !taken.includes(named) &&
            !wider.includes(named)
        ) {
            wider.push(named);
        }
    }
    return wider;
}
