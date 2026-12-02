// invariant: the one place of the program that reads a variable of the environment.
export function variable(name: string): string | undefined {
    return process.env[name];
}
