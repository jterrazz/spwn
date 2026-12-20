# configuration

How the program runs, declared as one section per unit and resolved once from the defaults, a file and the environment.

In this build, the engine resolves sections from defaults and the starting
directory's configuration file. It supplies no environment overrides.

## Owns

- [Sections](configuration.ts) declare typed keys and defaults. Resolution checks the file
  against all the sections and considers environment values if the caller supplies them.
- [Channels](channels.ts) give each build its names. [Places](place.ts) derive the paths
  a program uses from those names and its context.

## Never

- Opens a configuration file or consults the live environment to resolve a section.
- Sets the state of a machine. A [setting](../../machine/setting/README.md) owns that work.

[Configuration](../../../docs/reference/configuration.md) shows the sources the
shipped program actually supplies. The [resolver tests](__tests__/configuration.test.ts)
exercise precedence and refusals.
