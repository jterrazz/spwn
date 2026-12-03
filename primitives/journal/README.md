# journal

What happened, one line per act, kept and read back by time and by subject.

## Read it in five minutes

1. `contract/journal.ts`: a line, the two calls, each way they fail, and the store the memory keeps the lines in.
2. `internal/application/line.ts`: the rules on the clock it is handed: what a line is made of, the key it is kept under, how far back a read reaches, what is forgotten.
3. `internal/application/journal.ts`: the append, which screens a line before it is written, the read and the bound, on the book of its store.
4. `composition.ts`: where the store meets the contract, and all a program knows of the brick.
5. `specs/journal/`: every declared outcome, once, through the derived command; a line that holds nothing the call was handed; a word that holds a shape the kernel's screen names, refused; a name or a code outside the form of a word, refused; two acts at one instant, both kept; the bound.

`skill/SKILL.md` is generated from the declarations by `make skeleton-generate`.

## Owns

- A line: when an act ended, the call it was, how it ended (`done`, `refused`, `failed`) and the code of the failure it ended on. A line is made of words the program declared, and of nothing a call was handed: no input, no argument, no sentence of a failure, so what a call was handed never reaches it, and a word that holds a shape the kernel's screen names is refused.
- The store `journal.lines` of the memory, `kept`: a reset never reaches it. An act is one row, added and never rewritten, under a key that sorts as time does and a rank no other row of that instant holds.
- The bound: the newest 10,000 lines, none older than 30 days. The first append of a process, then one in 256, forgets the rest.
- The calls `journal.show`, the lines the oldest first, as far back as `--since` says, and `journal.kept`, the bound; every error code that starts with `journal.`.

## Contract

- Imports: `core/kernel`.
- Imported by: a program, which lists its store in the memory, hands it the shelf of that memory and the clock, and hands it every act that ended; no brick.

## Never

- A shelf of its own: the memory of the program holds the store, which this brick declares.
- Which call is an act: the program that hands it the acts says so.
- A line kept by the command line: only the engine holds the memory open for writing.

## What is a seed here

- A line names no machine and no author yet: who did an act and where comes with the brick that knows them, through a declared word, never through an input.
- It starts empty: nothing of the released program's journal is read.
