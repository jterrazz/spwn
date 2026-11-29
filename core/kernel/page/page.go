package page

import (
	"encoding/json"
	"fmt"
	"slices"
)

// value: what a mark or a notice means: the verdict of who gave the document on what it says.
type Tone string

const (
	Bad   Tone = "bad"
	Busy  Tone = "busy"
	New   Tone = "new"
	OK    Tone = "ok"
	Plain Tone = "plain"
	Warn  Tone = "warn"
)

// value: the units a number is given in: a share of a hundred, a size, a rate, a time, or a count of things.
type Unit string

const (
	Count         Unit = "count"
	Gigabytes     Unit = "GB"
	Megabytes     Unit = "MB"
	MegabytesASec Unit = "MB/s"
	Minutes       Unit = "min"
	Percent       Unit = "percent"
	weightDanger       = "danger"
	weightPlain        = "plain"
	weightPrimary      = "primary"
)

var (
	tones   = []Tone{Bad, Busy, New, OK, Plain, Warn}
	units   = []Unit{Count, Gigabytes, Megabytes, MegabytesASec, Minutes, Percent}
	weights = []string{weightDanger, weightPlain, weightPrimary}
)

// value: a number as the engine gives it, never as a sentence: its value in its unit, the whole it is a part of, the
// things it counts, and the one word said of it.
type Quantity struct {
	Note   string   `json:"note,omitempty"`
	Of     *float64 `json:"of,omitempty"`
	Things string   `json:"things,omitempty"`
	Unit   Unit     `json:"unit"`
	Value  float64  `json:"value"`
}

// value: a number over time: its points, the oldest first, the value a full bar stands for, and which measure of the
// page it is, counted from one.
type Series struct {
	Ceiling float64   `json:"ceiling"`
	Measure int       `json:"measure"`
	Points  []float64 `json:"points"`
}

// value: a button a document declares, of two kinds: a call of the program, named as the command line names it, or
// the opening of a page. What a call takes is given by the names its declaration gives its inputs.
type Action interface {
	json.Marshaler
	action() string
}

type Call struct {
	Arguments map[string]string `json:"arguments,omitempty"`
	Call      string            `json:"call"`
	Confirms  bool              `json:"confirms"`
	Label     string            `json:"label"`
	Target    string            `json:"target,omitempty"`
	Weight    string            `json:"weight"`
}

type Open struct {
	Label  string `json:"label"`
	Page   string `json:"page"`
	Weight string `json:"weight"`
}

// value: one choice among a few: its options, each by the id a pick sends and the label it is read by, and the id
// picked.
type Pick struct {
	Options []Option `json:"options"`
	Picked  string   `json:"picked"`
}

type Option struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// value: one cell of a table, of a closed list.
type Cell interface {
	json.Marshaler
	cell() string
}

type (
	Pressed struct {
		Action Action `json:"action"`
	}
	Amount struct {
		Amount Quantity `json:"amount"`
	}
	Meter struct {
		Amount  Quantity `json:"amount"`
		Measure int      `json:"measure"`
	}
	Spark struct {
		Amount Quantity `json:"amount"`
		Series Series   `json:"series"`
	}
	Instant struct {
		At string `json:"at"`
	}
	Badge struct {
		Text string `json:"text"`
		Tone Tone   `json:"tone"`
	}
	Duration struct {
		Seconds int `json:"seconds"`
	}
	Named struct {
		Label  string `json:"label"`
		Mark   string `json:"mark"`
		Nested bool   `json:"nested"`
		Opens  string `json:"opens,omitempty"`
	}
	Text struct {
		Quiet bool   `json:"quiet"`
		Text  string `json:"text"`
	}
)

// value: what a tile reads: an amount, or what was said in words when no number was given.
type Reading interface {
	json.Marshaler
	reading() string
}

type (
	Measured struct {
		Amount Quantity `json:"amount"`
	}
	Said struct {
		Figure string `json:"figure,omitempty"`
		Words  string `json:"words"`
	}
)

type Tile struct {
	Line   string  `json:"line"`
	Reads  Reading `json:"reads"`
	Series *Series `json:"series,omitempty"`
	Title  string  `json:"title"`
}

type Brief struct {
	Says  string `json:"says"`
	Title string `json:"title"`
}

// value: one block of a page, of a closed list of four: a notice, a row of tiles, a line of briefs, a table.
type Block interface {
	json.Marshaler
	block() string
}

type (
	Notice struct {
		Action Action `json:"action,omitempty"`
		Detail string `json:"detail"`
		Title  string `json:"title"`
		Tone   Tone   `json:"tone"`
	}
	Briefs struct {
		Briefs []Brief `json:"briefs"`
		None   string  `json:"none"`
	}
	Table struct {
		Columns []string `json:"columns"`
		None    string   `json:"none"`
		Rows    [][]Cell `json:"rows"`
		Title   string   `json:"title"`
	}
	Tiles struct {
		Tiles []Tile `json:"tiles"`
	}
)

// value: the document of a page: the sentence under its name, the actions of its head, what is picked beside and
// under them, its body as blocks in the order they are drawn, and what it says of itself while it holds none.
type Document struct {
	Actions []Action `json:"actions,omitempty"`
	Blocks  []Block  `json:"blocks"`
	None    string   `json:"none,omitempty"`
	Says    string   `json:"says"`
	Scope   *Pick    `json:"scope,omitempty"`
	Span    *Pick    `json:"span,omitempty"`
}

func (Call) action() string { return "call" }
func (Open) action() string { return "open" }

func (Pressed) cell() string  { return "action" }
func (Amount) cell() string   { return "amount" }
func (Meter) cell() string    { return "meter" }
func (Spark) cell() string    { return "spark" }
func (Instant) cell() string  { return "instant" }
func (Badge) cell() string    { return "badge" }
func (Duration) cell() string { return "duration" }
func (Named) cell() string    { return "named" }
func (Text) cell() string     { return "text" }

func (Measured) reading() string { return "amount" }
func (Said) reading() string     { return "said" }

func (Notice) block() string { return "notice" }
func (Briefs) block() string { return "briefs" }
func (Table) block() string  { return "table" }
func (Tiles) block() string  { return "tiles" }

// invariant: a value of a closed list is written with its kind first, then its own fields: what reads a document
// tells one kind from another by that word alone.
func kinded(kind string, fields any) ([]byte, error) {
	raw, err := json.Marshal(fields)
	if err != nil {
		return nil, err
	}
	if len(raw) <= 2 {
		return []byte(`{"kind":"` + kind + `"}`), nil
	}
	return append([]byte(`{"kind":"`+kind+`",`), raw[1:]...), nil
}

func (v Call) MarshalJSON() ([]byte, error) {
	type fields Call
	return kinded(v.action(), fields(v))
}

func (v Open) MarshalJSON() ([]byte, error) {
	type fields Open
	return kinded(v.action(), fields(v))
}

func (v Pressed) MarshalJSON() ([]byte, error) {
	type fields Pressed
	return kinded(v.cell(), fields(v))
}

func (v Amount) MarshalJSON() ([]byte, error) {
	type fields Amount
	return kinded(v.cell(), fields(v))
}

func (v Meter) MarshalJSON() ([]byte, error) {
	type fields Meter
	return kinded(v.cell(), fields(v))
}

func (v Spark) MarshalJSON() ([]byte, error) {
	type fields Spark
	return kinded(v.cell(), fields(v))
}

func (v Instant) MarshalJSON() ([]byte, error) {
	type fields Instant
	return kinded(v.cell(), fields(v))
}

func (v Badge) MarshalJSON() ([]byte, error) {
	type fields Badge
	return kinded(v.cell(), fields(v))
}

func (v Duration) MarshalJSON() ([]byte, error) {
	type fields Duration
	return kinded(v.cell(), fields(v))
}

func (v Named) MarshalJSON() ([]byte, error) {
	type fields Named
	return kinded(v.cell(), fields(v))
}

func (v Text) MarshalJSON() ([]byte, error) {
	type fields Text
	return kinded(v.cell(), fields(v))
}

func (v Measured) MarshalJSON() ([]byte, error) {
	type fields Measured
	return kinded(v.reading(), fields(v))
}

func (v Said) MarshalJSON() ([]byte, error) {
	type fields Said
	return kinded(v.reading(), fields(v))
}

func (v Notice) MarshalJSON() ([]byte, error) {
	type fields Notice
	return kinded(v.block(), fields(v))
}

func (v Briefs) MarshalJSON() ([]byte, error) {
	type fields Briefs
	return kinded(v.block(), fields(v))
}

func (v Table) MarshalJSON() ([]byte, error) {
	type fields Table
	return kinded(v.block(), fields(v))
}

func (v Tiles) MarshalJSON() ([]byte, error) {
	type fields Tiles
	return kinded(v.block(), fields(v))
}

// invariant: a document is sound before it is sent: it says its sentence, every tone, unit and weight is one of its
// closed list, every row of a table holds one cell per column, an empty table or line of briefs says what it says
// when it holds nothing, and an action names a call or a page. A document holds no route, no markup and no colour:
// its types have no place for one.
func (d Document) Sound() error {
	if d.Says == "" {
		return fmt.Errorf("the page does not say its sentence")
	}
	for _, act := range d.Actions {
		if err := soundAction(act); err != nil {
			return err
		}
	}
	for i, block := range d.Blocks {
		if err := soundBlock(block); err != nil {
			return fmt.Errorf("block %d: %w", i+1, err)
		}
	}
	return nil
}

func soundAction(act Action) error {
	switch a := act.(type) {
	case Call:
		if a.Call == "" || a.Label == "" || !slices.Contains(weights, a.Weight) {
			return fmt.Errorf("an action names no call, has no label or has a weight that is none of %v", weights)
		}
	case Open:
		if a.Page == "" || a.Label == "" || !slices.Contains(weights, a.Weight) {
			return fmt.Errorf("an action opens no page, has no label or has a weight that is none of %v", weights)
		}
	default:
		return fmt.Errorf("an action is of no kind")
	}
	return nil
}

func soundQuantity(q Quantity) error {
	if !slices.Contains(units, q.Unit) {
		return fmt.Errorf("an amount is in the unit %q, which is none of %v", q.Unit, units)
	}
	return nil
}

func soundBlock(block Block) error {
	switch b := block.(type) {
	case Notice:
		if b.Title == "" || !slices.Contains(tones, b.Tone) {
			return fmt.Errorf("a notice has no title, or a tone that is none of %v", tones)
		}
		if b.Action != nil {
			return soundAction(b.Action)
		}
	case Briefs:
		if b.None == "" {
			return fmt.Errorf("a line of briefs does not say what it says when it holds none")
		}
	case Tiles:
		for _, tile := range b.Tiles {
			if tile.Title == "" || tile.Reads == nil {
				return fmt.Errorf("a tile has no title or reads nothing")
			}
			if measured, isMeasured := tile.Reads.(Measured); isMeasured {
				if err := soundQuantity(measured.Amount); err != nil {
					return err
				}
			}
		}
	case Table:
		if b.Title == "" || b.None == "" || len(b.Columns) == 0 {
			return fmt.Errorf("a table has no title, no column, or does not say what it says when it holds no row")
		}
		for i, row := range b.Rows {
			if len(row) != len(b.Columns) {
				return fmt.Errorf("row %d of the table %q holds %d cells for %d columns", i+1, b.Title, len(row), len(b.Columns))
			}
			for _, cell := range row {
				if err := soundCell(cell); err != nil {
					return err
				}
			}
		}
	default:
		return fmt.Errorf("it is of no kind")
	}
	return nil
}

func soundCell(cell Cell) error {
	switch c := cell.(type) {
	case Pressed:
		if c.Action == nil {
			return fmt.Errorf("a cell holds no action")
		}
		return soundAction(c.Action)
	case Amount:
		return soundQuantity(c.Amount)
	case Meter:
		return soundQuantity(c.Amount)
	case Spark:
		return soundQuantity(c.Amount)
	case Badge:
		if !slices.Contains(tones, c.Tone) {
			return fmt.Errorf("a badge has the tone %q, which is none of %v", c.Tone, tones)
		}
	case nil:
		return fmt.Errorf("a cell is of no kind")
	}
	return nil
}
