// invariant: this is the one place of the program that reads a variable of the environment; every other file is
// handed what it needs, from the composition root of the program that runs.
export function variable(name: string): string | undefined {
    return process.env[name];
}
