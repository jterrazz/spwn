package catalog

import "strings"

// value: how much of a file a package writes: the whole file, one block
// between marker lines of its own, or values merged beside the owner's;
// empty where the package says it in its row's note alone.

type Part string

const (
	PartWhole  Part = "whole"
	PartBlock  Part = "block"
	PartMerged Part = "merged"
)

func (Part) Enum() []string {
	return []string{string(PartWhole), string(PartBlock), string(PartMerged)}
}

// value: one file a package writes when it is applied or installed, outside
// Machines' own folders: its path as the catalog writes it, how much of it,
// the block's id or its exact text where the package states one, and the
// row's note.

type FileWrite struct {
	Path  string
	Level Level
	Part  Part   `json:",omitempty"`
	Block string `json:",omitempty"`
	Text  string `json:",omitempty"`
	Note  string `json:",omitempty"`
}

// value: the words of a step whose method runs a script and whose package
// declares no file, the same in a plan and before an install.

const WritesUndeclared = "runs a script: its writes are not declared"

func (w FileWrite) Words() []string {
	// value: one file a package writes, in the owner's words: its path, then
	// how much of it is written (`whole`, `block` with its id, `merged
	// beside yours`); one whose package says how in its note alone says no
	// part.
	switch w.Part {
	case PartWhole:
		return []string{w.Path, "whole"}
	case PartMerged:
		return []string{w.Path, "merged beside yours"}
	case PartBlock:
		if w.Block != "" {
			return []string{w.Path, "block " + w.Block}
		}
		return []string{w.Path, "block"}
	}
	return []string{w.Path}
}

func Written(files []FileWrite) string {
	// value: the files a package writes, said on one line, each with how
	// much of it.
	said := make([]string, len(files))
	for i, f := range files {
		said[i] = strings.Join(f.Words(), " ")
	}
	return strings.Join(said, ", ")
}

func Witnessed(kind EffectKind) bool {
	// value: whether an effect of the kind writes its files through the
	// machine's files, where a world's witness sees each; any other writes
	// by a child process or through files of its own port.
	return kind == EffectTouch || kind == EffectDotfile || kind == EffectGitAliases || kind == EffectShell
}

// value: the file every shell block is written into.

const ShellFile = "~/.zshrc"

// invariant: the one answer to "which files does this package write": what
// its effect names (each file copied or touched, the git config its
// aliases go in, ~/.zshrc for each of its blocks), then its `writes` rows.
// A path the effect names is named once, with the note of its row.
func filesOf(effect Effect, rows []Stored) []FileWrite {
	var out []FileWrite
	switch e := effect.(type) {
	case Touch:
		out = append(out, FileWrite{Path: e.Path, Level: LevelSettings, Part: PartWhole})
	case Dotfiles:
		part := PartWhole
		switch e.Mode {
		case WriteBlock:
			part = PartBlock
		case WriteMerge:
			part = PartMerged
		case WriteFile:
		}
		for _, c := range e.Files {
			out = append(out, FileWrite{Path: c.To, Level: LevelSettings, Part: part, Note: "the embedded `" + c.From + "`"})
		}
	case GitAliases:
		out = append(out, FileWrite{Path: e.File, Level: LevelSettings, Part: PartBlock, Block: "alias"})
	case ShellBlocks:
		for _, b := range e.Blocks {
			out = append(out, FileWrite{Path: ShellFile, Level: LevelSettings, Part: PartBlock, Block: b.ID})
		}
	}
	effects := len(out)
	for _, w := range rows {
		named := false
		for i := range out[:effects] {
			if out[i].Path == w.Path {
				named = true
				if out[i].Note == "" {
					out[i].Note = w.Note
				}
			}
		}
		if named {
			continue
		}
		f := FileWrite{Path: w.Path, Level: w.Level, Text: w.Block, Note: w.Note}
		if w.Block != "" {
			f.Part = PartBlock
		}
		out = append(out, f)
	}
	return out
}

func (it Setting) Files() []FileWrite {
	// value: the files the setting writes on this machine, every row of its
	// `writes` with them.
	return filesOf(it.Effect, it.Writes)
}

func (it Package) Files(m MethodSpec, sys System) []FileWrite {
	// value: the files the package writes by a method on a system: a
	// setting's effect and its `writes` rows for that system; an app's
	// `writes` rows alone, its shell blocks being judged apart, block by
	// block.
	var rows []Stored
	for _, w := range it.Writes {
		if w.Placed.Matches(sys) {
			rows = append(rows, w)
		}
	}
	if it.Kind != KindSetting {
		return filesOf(nil, rows)
	}
	return filesOf(m.effect(), rows)
}

func (it Package) Undeclared(by Method, sys System) bool {
	// value: whether an app's method runs lines whose effect Machines did
	// not write (an installer fetched, a script of the package's) while the
	// package declares no file for this system: what such a run writes is
	// not known before it runs.
	if it.Kind == KindSetting || (by != MethodScript && by != MethodShell) {
		return false
	}
	return len(it.Files(MethodSpec{}, sys)) == 0
}
