// invariant: the one place of the program that reads the environment, and it reads two variables alone: the home, which
// places a shipped program, and the PATH git is found on to keep the copies of the Library's shared sources, as the
// oracle's program reads it; no other variable can reach it, so none other can choose how it runs.
export function home(): string | undefined {
    return process.env.HOME;
}

export function searched(): string | undefined {
    return process.env.PATH;
}
