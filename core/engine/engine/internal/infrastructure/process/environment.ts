// invariant: the one place of the program that reads the environment, and it reads the home alone: a shipped program is
// placed by its home, and no other variable can reach it, so none can choose how it runs.
export function home(): string | undefined {
    return process.env.HOME;
}
