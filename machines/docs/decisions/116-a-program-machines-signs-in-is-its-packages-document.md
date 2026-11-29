# ADR-116: A program Machines signs in is its package's document

**Status:** Proposed
**Date:** 2026-11-29

Machines is extended in two ways it never named: by data, a package document, and by code behind a keyed port. This record names the first for the accounts family, as an experiment: a sign-in provider is a document and no Go. The word for the concept is **extension**; the point a family publishes is a **slot**, here `signin`, which a document alone fills. There is no zone for extensions and no generic interface for them.

## Context

The programs Machines signs in were two Go tables in the package every family imports: how each is read, logged in and logged out (`LoginPrograms`, `apps/engine/catalog/accounts.go`), and how a granted password reaches each inside a VM (`Deliveries`, `apps/engine/catalog/grants.go`). Everything else was already derived from them: the names a call and a Machinefile accept, the rows a surface lists, the words a client draws. So adding a program was two rows of Go, and the accounts family's Go named five programs and Claude's plans.

## Decision

- **The slot is `signin`, and a document fills it.** A program is the `signin` key of the package that provides its command, and its `grant` key beside it ([the package format](../reference/catalog.md#a-sign-in-and-its-grant)). The catalog decodes them strictly, as it decodes every key; the one `cli` adapter runs what they say.
- **The order is the document's.** A `rank` orders a program among the others, since a package has no order of its own; two packages at one rank, or signing in one program, are refused when the catalog is judged whole.
- **A program's command is one its package provides.** `npm` is signed in by `node`'s document, which provides it.
- **The guest's PATH is written `{path}`** in a grant's lines, where the Go tables joined a constant.
- **The built-in packages alone are read.** The programs are closed enumerations of the wire and of the Machinefile's schema, compiled by `make generate`; an owner's own package adds none.
- **The family names no program.** A test reads the accounts, vault and grants families and the two files that hold the documents' keys for every program's name, label and brand, and expects none.
- **`wrangler` stays a row of Go.** No package installs it, and a package of its own adds an app to every machine's list; the test names it as the one exception, in a list that only shrinks.

## Consequences

- A new program whose command a package already provides costs two keys of that document and `make generate`; the recorded answers that list every program move with it, as they did before.
- A program no package installs cannot be a document until the owner rules on one of two forms: its package, which every machine then lists as an app, or a document that is a sign-in and no app.
- A document cannot say a logo: a program is drawn by its `brand`, and a brand the apps hold no mark for is drawn by their fallback.
- Not decided here: whether the keys' types leave `apps/engine/catalog` for the accounts family, which waits on the compiled table writing a type of another package; whether an owner's own package may sign in a program.
- Not proven: a program whose sign-in needs a rule the keys do not say (a grant delivered to a server, as Tailscale's auth key is planned to be).
