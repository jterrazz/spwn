# page

The document of a page: fifteen blocks of a closed list, written once for every face that draws one.

## Contract

- Owns: the shape of a page's document (its sentence, the actions of its head, which are its next steps, two at most, what is picked, its blocks); the fifteen blocks, `notice`, `tiles`, `briefs` and `table` in `page.go`, and `cards`, `code`, `holds`, `words`, `browser`, `facts`, `split`, `steps`, `form`, `shares` and `list` in `blocks.go`; the two controls a setting of a form is changed with, a `choice` whose every option is a button and a `switch` with the button its press makes; the switch at the end of a card, whose press is a call; what a card shows, its thing at rest, its screen, its series, or a glimpse of the page it opens; the nine cells of a table; a quantity, a series, a tone, a unit; an action, which names a call as the command line names it or opens a page, and says what the call asks of the owner first (`none`, `yes`, or a `name` typed and which input is typed); and `Sound`, which refuses a document before it is sent.
- Owns: the six patterns of a page (`dashboard`, `table`, `object`, `gallery`, `document`, `settings`), what each holds, and `Fits`, which refuses a block its pattern does not hold, in `pattern.go`.
- Owns: the icons a face draws beside a page in its tree, one closed list of generic shapes (`arrows`, `checklist`, `database`, `grid`, `key`, `layers`, `link`, `plug`, `pulse`, `server`, `shapes`, `sun`), in `icon.go`.
- Owns: the navigation of the window (three spaces, their groups, the places that have a tree of their own, the inbox, what waits) and a page as `pages.list` lists it, with the line it reads where it is not open, in `navigation.go`; and what a read of a page and an act answer, each by one word of state, in `read.go`.
- Owns: `Closed`, in `closed.go`, every closed list a page puts on the wire, declared whole: the words of each named text and the variants of each interface, so that a word or a variant added moves the mark of every channel that carries a page.
- Imports: `core/kernel/schema`, for the closed lists.
- Imported by: the API of extensions, `core/extension`, which gives every name of it to a presenter; the engine, which hands the document to a face.
- For an extension: the vocabulary of a page of blocks. A presenter under `page/` folds what a call answered into a document, and the conformance suite holds it to `Sound` and to `Fits`.

A document holds no route, no markup and no colour of its own: its types have no place for one, and the colours a glimpse of a palette shows are named by their token, as a mark names its icon. A value of a closed list is written with its `kind` first, and the desktop app tells one from another by that word. A list that holds nothing is written `[]`, never `null`.

A document says that a button asks, and never the question: its title, what the call does and what is lost are the declaration of the call, which every face reads.

## What it does not hold yet

- **What a pattern holds is judged at the top of a page alone**: the blocks inside a `split` or beside a `browser` are held to `Sound`, not to `Fits`.
- **How many cards stand on a line** is not said: a document holds no layout, so the desktop app picks it.
- **No pattern holds `steps`**: the walk of the Guide is drawn over the window, and no presenter writes one yet.
- **No presenter writes a `form` or `shares` yet**: the demo of the desktop app draws the first of each.
- **The arguments of an action** are text by name. They become the inputs their call declares when the types of a call are generated for TypeScript.
- **A page is read once**: `pages.read` and `navigation.read`, which answer a read and the navigation, are the engine's (`core/engine/navigation`), and neither answers again when what it holds changes.
