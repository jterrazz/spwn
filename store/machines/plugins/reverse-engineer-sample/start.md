# Start here

Try the included project first. It uses sample data and needs no account.
Run these commands in the machine’s terminal.

```sh
export PATH="$HOME/.local/bin:$PATH"
job-sample
```

Open `~/work/sample` to see the result. Running `job-sample` again replaces
the sample outputs, so save your own work elsewhere. Delete the folder when
you like. Checks leave it alone.

You can work here yourself or ask an agent on your Mac to use the Spwn CLI.
Tell it the name of this machine and what it may change.

For Claude Code inside the machine, sign in with `claude auth login`, then
run `claude` in your project folder. Review the skills in `~/.claude/skills`
before using them on private files. Keep credentials out of `~/work`.

## Your first comparison

Use Claude Code in `~/work` to get the job’s agent instructions and the
`reverse-engineer-anything` skill. You can also use `rea` directly without
an account. The tools and the sample work offline after installation.

Run `rea-check` to check the release, the skill, a native build, the file
readers and the connections to Ghidra, Kuna, WABT, Apktool and JADX.
A missing command appears by name. Sign-in is checked separately.

A plug-in stopped loading after an update. Run `job-sample` to build both
versions locally. REA identifies the files and LLVM compares their public
names. Read `~/work/sample/report.md`. The two libraries,
their source, the public names and `changes.json` are there to check.

[The guide](guide.md) covers other file formats and a task for your agent.
Type `rea-source` to locate the source and manual for this release offline.
Use copies of files you own or have permission to examine. Keep your own work
outside the sample folder.
