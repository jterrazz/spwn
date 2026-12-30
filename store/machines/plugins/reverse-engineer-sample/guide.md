# Compare a pair of builds

Start with two copies of a project you own or have permission to inspect.
Keep the originals unchanged. Record the version, build options and platform
for each copy. A difference between two platforms can look like a change
between releases.

## Start with REA

The [official REA release](https://github.com/morluto/rea/releases/tag/rea-agents-7.2.0)
is installed as `rea` alongside Node.js. The `rea-ready` check verifies its
version. The sample asks REA to identify both files. See `before.json`
and `after.json` for their format and architecture. LLVM reads the public
names only after REA confirms the two files are ARM64 ELF builds.

Read the [source at the release commit](https://github.com/morluto/rea/tree/b945c9c83362fc49e12082378d09f77b2a386544)
offline with `rea-source`. It prints the path to the repository snapshot.
The package supplies the executable. The source copy includes the full manual,
without Git history or third-party submodule contents.

```sh
cat "$(rea-source)/docs/README.md"
```

Start in `~/work`. Claude Code can use the
[official REA skill](https://github.com/morluto/rea/tree/rea-agents-7.2.0/.agents/skills/reverse-engineer-anything).
Other agents can follow `AGENTS.md` and use the same local `rea` command.
No global client registration is needed for this workflow.

Run `rea-check` to repeat the five checks. It lists every result and exits
with status 1 if any check fails. Use `rea-check && job-sample` in a script
to run the sample only when the machine is ready. If REA timed out, retry
when the machine is less busy. For a missing reader, open this machine in
Spwn and review the plan for restoring it.

## Which tools are connected?

- **Ghidra 12.2** runs with Temurin JDK 25. On the first install, Spwn builds
  its native decompiler from the source in the release. Allow several minutes.
  The job runs headless. Keep the source or debug symbols of your own program
  so you can test conclusions against the actual code.
- **[Kuna 1.1000](https://github.com/Noelo-Lab/kuna/releases/tag/v1.1000)**
  gives you a second reading of the same compiled library. The Linux ARM64
  release includes its own processor specifications. Compare its result with
  Ghidra and check any disagreement against your original source.
- **WABT 1.0.42** lets REA inspect WebAssembly interfaces. The included build
  matches REA’s version requirements.
- **Apktool 3.0.3** reads packaged Android resources. Inspect a copy of your own
  app to compare the translations or icons you shipped.
- **JADX** reads the package name and manifest of an Android build. REA uses
  the [headless bridge 0.8.0](https://github.com/1013503897/jadx-headless-mcp/releases/tag/v0.8.0)
  with the same JDK as Ghidra.

Run `rea-check providers-ready` to check all five. It asks REA to read an
export in a tiny WebAssembly file, verify Apktool and check that Ghidra,
Kuna and JADX can find their dependencies.
The launcher supplies the installed paths. Explicit settings in your terminal
take precedence. The checks always use the versions installed by this job.

## Why does the full doctor list other tools?

Run `rea-check` to test this job. The broader `rea doctor` can report four
other items even when this machine is ready.

- **Hopper and IDA** are other engines. This machine uses Ghidra and Kuna.
- **`skill:identity`** checks for a skill managed by REA. Spwn installs the
  Claude Code copy. Run `rea-check rea-skill-ready` to compare its instructions
  and nine reference pages with the pinned source. Local edits stay intact.
- **`registration:claude_code`** checks the client’s server configuration.
  The agent runs the CLI inside the machine. This job leaves global MCP
  settings alone.

## What broke?

Run `job-sample` in this machine. A plug-in used to call a function called
`palette_rgb`. The next release still has the same library name. Can the old
plug-in find what it needs?

1. Open `~/work/sample/before.txt` and `after.txt`. Each lists the names
   a client can use. Find one that stayed, one that went away and one that arrived.
2. Check both C files. The new function takes an extra argument. The version
   function kept its name but returns a different number.
3. Compare your findings with `report.md`. The same three lists are in
   `changes.json` for a script or agent. The report comes from the two
   compiled libraries. Neither library runs.

## What else can I bring?

| Your material                          | What to look for                                                  | Included tools                                  |
| -------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| A Linux library and its previous build | Exported names, types and layout changes                          | LLVM, GNU Binutils, abidiff, pahole             |
| A Mac or Windows build                 | Format, architecture, sections and symbols                        | file, llvm-readobj, llvm-objdump                |
| A Java archive or Android app          | Package layout, public methods and packaged resources             | jar, javap, aapt, Apktool, JADX                 |
| An Apple project or Windows build      | Property lists and executable file structure                      | plistutil, Python macholib and pefile           |
| A collection of exported media         | Metadata, file types and changes between exports                  | ExifTool, file, Python magic                    |
| A structured data export               | XML structure and schema definitions                              | xmllint, protoc                                 |
| Compressed build outputs               | Inventory and archive structure                                   | bsdtar, unzip, zstd                             |
| A WebAssembly module                   | Imports, exports and type signatures                              | wasm-objdump, wasm2wat                          |
| A recorded signal from your own design | Available logic decoders and saved sample annotations             | sigrok-cli, prlimit                             |
| A saved test recording                 | Packet counts and file details from a capture you provide         | TShark, capinfos, prlimit                       |
| A file in your own format              | Whether a local rule recognizes the expected marker               | YARA                                            |
| A saved project or local database      | File signature, schema and differences between two exports        | xxd, SQLite, Python, jq                         |
| Your source tree                       | The code that produces a format and a small test that verifies it | Clang, GCC, GDB, CMake, Ninja, Git, Node.js, uv |

The machine runs Linux on ARM64. Reading file headers does not make another
platform's programs runnable. A stripped file may have no type information.
For a source-level comparison, keep the debug information from your own build.

The [REA compatibility guide](https://github.com/morluto/rea/blob/rea-agents-7.2.0/docs/reference/supported-targets.md)
distinguishes built-in readers from optional providers. This job focuses on
local files. Leave live capture permissions off. Commercial licenses,
physically attached devices and tools that require a different processor or
operating system are outside this setup.

## Ask your agent

> Compare my two builds without running them. Which public names changed?
> Show the evidence for each finding. Mark anything you cannot infer. Suggest
> a compatibility test and leave my originals untouched.

Save your findings outside the sample folder. Name both inputs, the observable
difference, its impact on callers and one check that would confirm it. Separate
what the files show from what a test or the source would have to prove.
