// invariant: the one place of the program that reads the environment, and it reads the home alone: a shipped program is
// placed by its home, and no other variable can reach it, so none can choose how it runs.
export function home(): string | undefined {
    return process.env.HOME;
}

// invariant: beside the home, this place reads the kind of the terminal and the language alone, which a program run
// at the person's terminal is handed and nothing else reads, so they choose how that program draws, never how Spwn
// runs (plan amendment 112, the SMOKE-FIX re-check's finding 6).
export function atTheTerminal(): Readonly<Partial<Record<'LANG' | 'TERM', string>>> {
    const kind = process.env.TERM;
    const language = process.env.LANG;
    return {
        ...(kind === undefined ? {} : { TERM: kind }),
        ...(language === undefined ? {} : { LANG: language }),
    };
}
