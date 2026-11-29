# migrations

The numbered steps that bring the memory of the engine from one shape to the next, forward only, each proved on a captured file.

## Contract

- Owns: the chain of steps, each a number and a change of documents; the number the file carries; the run of the whole chain when the engine starts, in one transaction, on a file copied beside first; the before and the after of each step, captured, without which its property stays pending.
- Imports: `core/kernel`, for `schema`, and `memory` through its contract.
- Imported by: `engine`, which runs the chain before any brick opens the memory.
- For an extension: nothing; a history has one shape, declared by the extension that keeps it.

A step that fails rolls everything back and names itself; the file of before is still there. An older program that meets a newer memory starts on the copy made before the chain ran, keeps the newer file beside, and says so once.

Only two places of the tree may name an old shape: a step here, which reads one to change it, and a `retired.go`, which is the words of a refusal and reads nothing. Every other file describes what is read now.

Nothing of this is written yet: the rule that holds the old shapes to these two places arrives with the first step. The chain is kept until the first public version, then squashed.
