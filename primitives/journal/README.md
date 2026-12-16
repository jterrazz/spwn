# journal

What happened, one line per act, kept and read back by time and by subject.

## Read it in five minutes

1. `contract/journal.ts`: a line, the two calls, each way they fail, and the store the memory keeps the lines in.
2. `internal/application/line.ts`: the rules on the clock it is handed: what a line is made of, the key it is kept under, how far back a read reaches, what is forgotten.
3. `internal/application/journal.ts`: the append, which screens a line before it is written, the read and the bound, on the book of its store.
4. `composition.ts`: where the store meets the contract, and all a program knows of the brick.
5. `specs/journal/` covers outcomes, secret screening, the handling of external output, concurrent acts and limits on storage and replies.

`skill/SKILL.md` is generated from the declarations by `make skeleton-generate`.

## Owns

- An act records its UTC end time, declared call name, outcome and any failure code. The journal does not copy the request, arguments or failure message into the metadata. It refuses metadata that looks like a secret.
- The optional `output` field contains external package-manager text, including failed steps. It can repeat input or identify local files. Before truncation the engine screens each raw stream and a copy with terminal sequences removed and line breaks normalized. Only the copy undergoes Unicode NFKC normalization, conversion of space separators and tabs to ordinary spaces, and removal of format characters. When the copy differs, the engine also checks for spaces splitting credential names. A hit in either view of a changed stream withholds that stream. Clean output retains its original characters. It joins stdout and stderr in that order, limits the whole act to 16,384 UTF-16 code units including an ellipsis when truncated, and screens the result again. It escapes controls and sensitive Unicode characters for storage and verifies that the record reader returns the exact text. If the serialized row still looks sensitive or cannot round-trip, including a lone surrogate, the journal keeps the act with a withholding notice. Screening recognizes known patterns and cannot guarantee that all private text is removed.
- The CLI escapes control characters and marks output lines with `|`. JSON carries the screened text as data. Treat that field as untrusted when displaying it.
- The memory keeps `journal.lines` across resets. Each act gets a new row under its time and a unique rank for that instant.
- Output has the same retention as its act. The first append of each process and every 256th append thereafter prune rows older than 30 days and rows beyond the newest 10,000.
- Authorized remote callers can read `journal.show`, including screened output. It returns matching acts oldest first, optionally filtered by `--since`. The encoded reply has a 6 MiB budget below the socket’s 8 MiB limit. It reserves space for all matching acts and damaged keys, then includes whole outputs newest first. Older outputs that do not fit show an omission notice in the reply only. If metadata alone exceeds the budget, the read fails explicitly. `journal.kept` reports retention.

## Contract

- Imports: `core/kernel`.
- Imported by: a program, which lists its store in the memory, hands it the shelf of that memory and the clock, and hands it every act that ended; no brick.

## Never

- A shelf of its own: the memory of the program holds the store, which this brick declares.
- Which call is an act: the program that hands it the acts says so.
- A line kept by the command line: only the engine holds the memory open for writing.

## What is a seed here

- A line still names no machine. New engine lines identify the actor (`you`, `upkeep` or `need-fix`) and carry elapsed milliseconds as decimal text in storage and an integer on the wire. Rule runs carry a closed rule id and omit external output. Older rows retain their original fields.
- It starts empty: nothing of the released program's journal is read.
