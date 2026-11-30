package ui

// value: what a command shows, as a value: blocks in the order they are drawn. It names no thing of the program: a
// presenter fills it, and an adapter writes it for the reader it has, a person or a pipe.
type View struct {
	Blocks []Block
}

// value: one block of a view, of a closed list: a heading, fields, a table, lines, a refusal.
type Block interface {
	block() string
}

// value: one cell: its text, the tone it is said in, and the mark before it.
type Cell struct {
	Text string
	Tone Tone
	Mark Mark
}

// value: one label and what is read of it.
type Field struct {
	Label string
	Value Cell
}

type (
	// value: a line above what follows, which says what it is about.
	Heading struct {
		Text Cell
	}
	// value: labels each with a value, one per line.
	Fields struct {
		Fields []Field
	}
	// value: rows of cells under the columns that name them.
	Table struct {
		Columns []string
		Rows    [][]Cell
	}
	// value: lines said one after another.
	Lines struct {
		Lines []Cell
	}
	// value: what was refused, in the words of its owner, then what to do about it, led by the word that says so.
	Refusal struct {
		Says   string
		Leads  string
		Repair string
	}
)

func (Heading) block() string { return "heading" }
func (Fields) block() string  { return "fields" }
func (Table) block() string   { return "table" }
func (Lines) block() string   { return "lines" }
func (Refusal) block() string { return "refusal" }

// value: the kinds of block a view may hold, by the word each says.
var Kinds = []string{"heading", "fields", "table", "lines", "refusal"}

// value: what kind a block is, said by the block itself.
func Kind(b Block) string { return b.block() }

// value: one text with nothing more to say.
func Plain(text string) Cell { return Cell{Text: text} }
