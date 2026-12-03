// invariant: the command line's lists are files of the face, embedded in the program as files when it is built and
// read where the program holds them: `messages.yaml`, `commands.yaml`, and the template of each shell's completion.
// Nothing of them is copied into the code, so the oracle and the port read the same lists.
async function read(imported: Promise<unknown>): Promise<string> {
    const held: unknown = await imported;
    const path: unknown =
        typeof held === 'object' && held !== null ? Reflect.get(held, 'default') : undefined;
    return typeof path === 'string' ? await Bun.file(path).text() : '';
}

// value: the lists of the command line as values: its messages and its commands, read from their YAML, and the
// template of each shell's script by the name of the shell.
export type Listed = {
    readonly commands: unknown;
    readonly messages: unknown;
    readonly scripts: Readonly<Record<string, string>>;
};

export async function listed(): Promise<Listed> {
    const [messages, commands, bash, fish, zsh] = await Promise.all([
        read(import('../../../messages.yaml', { with: { type: 'file' } })),
        read(import('../../../commands.yaml', { with: { type: 'file' } })),
        read(import('./completion/bash', { with: { type: 'file' } })),
        read(import('./completion/fish', { with: { type: 'file' } })),
        read(import('./completion/zsh', { with: { type: 'file' } })),
    ]);
    return {
        commands: Bun.YAML.parse(commands),
        messages: Bun.YAML.parse(messages),
        scripts: { bash, fish, zsh },
    };
}
