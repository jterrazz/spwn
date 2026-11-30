package page

import (
	"encoding/json"
	"fmt"
	"slices"
)

// value: what a call asks of the owner before it is made, as its command line does: nothing; a yes or a no; or the
// name of what it is made on, typed, and then which input of the call is typed. The question and what is lost are
// the declaration of the call's: a document repeats neither.
type Asks struct {
	Kind  string `json:"kind"`
	Input string `json:"input,omitempty"`
}

const (
	AsksNothing = "none"
	AsksYes     = "yes"
	AsksName    = "name"
)

var asked = []string{AsksNothing, AsksYes, AsksName}

// value: words under a tone, where no kind is said: the state of a card, or of what is open in a browser.
type Stamp struct {
	Text string `json:"text"`
	Tone Tone   `json:"tone"`
}

// value: what a card shows of the thing it stands for: at rest, the state it is in since an instant and what is said
// of it; the instant of the screen it showed last, never the picture; or its series over a span of seconds. Or a
// glimpse of the page it opens, over what is said of that page: colours by the name of their token, marks by the
// name of their icon, or the sketch of a page.
type Preview interface {
	json.Marshaler
	preview() string
}

type (
	Rest struct {
		At    string `json:"at"`
		Says  string `json:"says"`
		State string `json:"state"`
	}
	Screen struct {
		At string `json:"at"`
	}
	Trend struct {
		Measured string `json:"measured"`
		Series   Series `json:"series"`
		Span     int    `json:"span"`
	}
	Swatches struct {
		Colours []string `json:"colours"`
		Says    string   `json:"says"`
	}
	Glyphs struct {
		Marks []string `json:"marks"`
		Says  string   `json:"says"`
	}
	Sketch struct {
		Says string `json:"says"`
	}
)

type Figure struct {
	Reads Reading `json:"reads"`
	Title string  `json:"title"`
}

// value: one card, a thing by its name: its mark, its label, one line said of it, its state, what it shows, a few
// figures, the page it opens, what is said at its end of where a press leads, and the switch at its end, the one a
// setting is changed with, whose press turns its thing the other way.
type Card struct {
	Badge    *Stamp   `json:"badge,omitempty"`
	Figures  []Figure `json:"figures,omitempty"`
	Label    string   `json:"label"`
	Line     string   `json:"line"`
	Mark     string   `json:"mark"`
	Nested   bool     `json:"nested"`
	Opens    string   `json:"opens,omitempty"`
	Preview  Preview  `json:"preview,omitempty"`
	Switch   *Switch  `json:"switch,omitempty"`
	Trailing string   `json:"trailing,omitempty"`
}

// value: one share of a whole, by its label: how much it holds.
type Share struct {
	Amount Quantity `json:"amount"`
	Label  string   `json:"label"`
}

// value: one line of a file as it is written, and whether it is added to it, changed in it, or plain.
type Written struct {
	Change string `json:"change"`
	Text   string `json:"text"`
}

const (
	LineAdded   = "added"
	LineChanged = "changed"
	LinePlain   = "plain"
)

var changes = []string{LineAdded, LineChanged, LinePlain}

// value: one part of a line of what a thing holds: another thing by its name, or a word between two.
type Part interface {
	json.Marshaler
	part() string
}

type (
	Chip struct {
		Label string `json:"label"`
		Mark  string `json:"mark"`
		Opens string `json:"opens,omitempty"`
		Quiet bool   `json:"quiet"`
	}
	Word struct {
		Text string `json:"text"`
	}
)

type Held struct {
	Label string `json:"label"`
	Parts []Part `json:"parts"`
}

// value: what waits on a row of a tree: how much, and whether it waits for the owner.
type Waits struct {
	Amount Quantity `json:"amount"`
	Urgent bool     `json:"urgent"`
}

// value: one row of a tree of files: the id a press sends, how deep it is (a source at 0, a folder at 1, a file at
// 2), its label and the small words beside it, the page it opens, whether a folder is unfolded, whether it is the
// current one, and what waits on it. A row that says whether it is unfolded is a folder, at any depth.
type Twig struct {
	Current  bool   `json:"current"`
	Deep     int    `json:"deep"`
	ID       string `json:"id"`
	Label    string `json:"label"`
	Note     *Waits `json:"note,omitempty"`
	Page     string `json:"page,omitempty"`
	Small    string `json:"small,omitempty"`
	Unfolded *bool  `json:"unfolded,omitempty"`
}

// value: what stands beside a tree: the thing open in it, with a head of its own over its own blocks; a panel with no
// label has no head, and its blocks stand alone.
type Panel struct {
	Actions []Button `json:"actions"`
	Badge   *Stamp   `json:"badge,omitempty"`
	Blocks  []Block  `json:"blocks"`
	Label   string   `json:"label"`
	Mark    string   `json:"mark"`
	Says    string   `json:"says"`
}

type Sought struct {
	Label string `json:"label"`
	Text  string `json:"text"`
}

type Fact struct {
	Label string `json:"label"`
	Value Cell   `json:"value"`
}

// value: one stage of a walk through a few things in order, a step: its label, the page it opens, whether it is the
// current one, and the tone it was left in once it is behind, none while it is ahead.
type Stage struct {
	Current bool   `json:"current"`
	Label   string `json:"label"`
	Opens   string `json:"opens"`
	Tone    Tone   `json:"tone,omitempty"`
}

// value: what a step has typed: the argument a call of the step carries its text as, its label, and its text.
type Field struct {
	Argument string `json:"argument"`
	Label    string `json:"label"`
	Text     string `json:"text"`
}

// value: the step a walk is on: its label, what is needed of it in a few words, what it says then the detail of it,
// the state it is in or the field it has typed, and its buttons, the first the one that leads.
type Stepped struct {
	Actions []Button `json:"actions"`
	Badge   *Stamp   `json:"badge,omitempty"`
	Detail  string   `json:"detail"`
	Field   *Field   `json:"field,omitempty"`
	Label   string   `json:"label"`
	Needed  string   `json:"needed"`
	Says    string   `json:"says"`
}

// value: what a setting is changed with: a choice among a few, each option a button and the one picked marked; or a
// switch, on or off, with the button a press on it makes.
type Control interface {
	json.Marshaler
	control() string
}

type (
	Choice struct {
		Options []Choosing `json:"options"`
	}
	Switch struct {
		On    bool   `json:"on"`
		Press Button `json:"press"`
	}
)

// value: one option of a choice: the button a press on it makes, whose label it is read by, and whether it is the
// one picked.
type Choosing struct {
	Action Button `json:"action"`
	Picked bool   `json:"picked"`
}

// value: one setting of a form: its label, what it does in a sentence, and what it is changed with.
type Setting struct {
	Control Control `json:"control"`
	Detail  string  `json:"detail"`
	Label   string  `json:"label"`
}

// value: one item of a list: its words, the tone of its dot, and what is read of it at its end, when anything is.
type Item struct {
	Label string `json:"label"`
	Tone  Tone   `json:"tone"`
	Value Cell   `json:"value,omitempty"`
}

// value: the eleven blocks beside the first four: cards under a title; the lines of a file; the lines of what a thing
// is made of; one quiet paragraph; a tree of files beside the one open; facts, each a label and what is read of it;
// main blocks beside side ones; a walk under its title, the step it is on beside every step, over what its foot
// says of the whole; a form, settings under a title; a whole cut in its shares, each in its colour, then what is
// left of it; and a list under its title, one item to a line. A block with a title may say an aside at its end: a
// badge, or text.
type (
	Shares struct {
		Parts []Share `json:"parts"`
		Rest  Share   `json:"rest"`
	}
	List struct {
		Aside Cell   `json:"aside,omitempty"`
		Items []Item `json:"items"`
		Title string `json:"title"`
	}
	Cards struct {
		Aside Cell   `json:"aside,omitempty"`
		Cards []Card `json:"cards"`
		Title string `json:"title"`
	}
	Code struct {
		Aside Cell      `json:"aside,omitempty"`
		Lines []Written `json:"lines"`
		Title string    `json:"title"`
	}
	Holds struct {
		Aside Cell   `json:"aside,omitempty"`
		Rows  []Held `json:"rows"`
		Title string `json:"title"`
	}
	Words struct {
		Aside Cell   `json:"aside,omitempty"`
		Text  string `json:"text"`
		Title string `json:"title"`
	}
	Browser struct {
		Beside Panel  `json:"beside"`
		None   string `json:"none"`
		Rows   []Twig `json:"rows"`
		Sought Sought `json:"sought"`
	}
	Facts struct {
		Facts []Fact `json:"facts"`
		Title string `json:"title"`
	}
	Split struct {
		Main []Block `json:"main"`
		Side []Block `json:"side"`
	}
	Steps struct {
		Foot  string  `json:"foot"`
		On    Stepped `json:"on"`
		Steps []Stage `json:"steps"`
		Title string  `json:"title"`
	}
	Form struct {
		Aside Cell      `json:"aside,omitempty"`
		Rows  []Setting `json:"rows"`
		Title string    `json:"title"`
	}
)

func (Choice) control() string { return "choice" }
func (Switch) control() string { return "switch" }

func (Rest) preview() string     { return "rest" }
func (Screen) preview() string   { return "screen" }
func (Trend) preview() string    { return "series" }
func (Swatches) preview() string { return "colours" }
func (Glyphs) preview() string   { return "marks" }
func (Sketch) preview() string   { return "sketch" }

func (Chip) part() string { return "chip" }
func (Word) part() string { return "word" }

func (Cards) block() string   { return "cards" }
func (Code) block() string    { return "code" }
func (Holds) block() string   { return "holds" }
func (Words) block() string   { return "words" }
func (Browser) block() string { return "browser" }
func (Facts) block() string   { return "facts" }
func (Split) block() string   { return "split" }
func (Steps) block() string   { return "steps" }
func (Form) block() string    { return "form" }
func (Shares) block() string  { return "shares" }
func (List) block() string    { return "list" }

// value: the kinds of block a document may hold, by the word each says: the one list every face draws from.
var Kinds = []string{"notice", "tiles", "briefs", "table", "cards", "code", "holds", "words", "browser", "facts", "split", "steps", "form", "shares", "list"}

func (v Shares) MarshalJSON() ([]byte, error) {
	type fields Shares
	v.Parts = listed(v.Parts)
	return kinded(v.block(), fields(v))
}

func (v Rest) MarshalJSON() ([]byte, error) {
	type fields Rest
	return kinded(v.preview(), fields(v))
}

func (v Screen) MarshalJSON() ([]byte, error) {
	type fields Screen
	return kinded(v.preview(), fields(v))
}

func (v Trend) MarshalJSON() ([]byte, error) {
	type fields Trend
	v.Series.Points = listed(v.Series.Points)
	return kinded(v.preview(), fields(v))
}

func (v Swatches) MarshalJSON() ([]byte, error) {
	type fields Swatches
	v.Colours = listed(v.Colours)
	return kinded(v.preview(), fields(v))
}

func (v Glyphs) MarshalJSON() ([]byte, error) {
	type fields Glyphs
	v.Marks = listed(v.Marks)
	return kinded(v.preview(), fields(v))
}

func (v Sketch) MarshalJSON() ([]byte, error) {
	type fields Sketch
	return kinded(v.preview(), fields(v))
}

func (v Chip) MarshalJSON() ([]byte, error) {
	type fields Chip
	return kinded(v.part(), fields(v))
}

func (v Word) MarshalJSON() ([]byte, error) {
	type fields Word
	return kinded(v.part(), fields(v))
}

func (v Held) MarshalJSON() ([]byte, error) {
	type fields Held
	v.Parts = listed(v.Parts)
	return json.Marshal(fields(v))
}

func (v Panel) MarshalJSON() ([]byte, error) {
	type fields Panel
	v.Actions, v.Blocks = listed(v.Actions), listed(v.Blocks)
	return json.Marshal(fields(v))
}

func (v Cards) MarshalJSON() ([]byte, error) {
	type fields Cards
	v.Cards = listed(v.Cards)
	return kinded(v.block(), fields(v))
}

func (v Code) MarshalJSON() ([]byte, error) {
	type fields Code
	v.Lines = listed(v.Lines)
	return kinded(v.block(), fields(v))
}

func (v Holds) MarshalJSON() ([]byte, error) {
	type fields Holds
	v.Rows = listed(v.Rows)
	return kinded(v.block(), fields(v))
}

func (v Words) MarshalJSON() ([]byte, error) {
	type fields Words
	return kinded(v.block(), fields(v))
}

func (v Browser) MarshalJSON() ([]byte, error) {
	type fields Browser
	v.Rows = listed(v.Rows)
	return kinded(v.block(), fields(v))
}

func (v Facts) MarshalJSON() ([]byte, error) {
	type fields Facts
	v.Facts = listed(v.Facts)
	return kinded(v.block(), fields(v))
}

func (v Split) MarshalJSON() ([]byte, error) {
	type fields Split
	v.Main, v.Side = listed(v.Main), listed(v.Side)
	return kinded(v.block(), fields(v))
}

func (v Stepped) MarshalJSON() ([]byte, error) {
	type fields Stepped
	v.Actions = listed(v.Actions)
	return json.Marshal(fields(v))
}

func (v Steps) MarshalJSON() ([]byte, error) {
	type fields Steps
	v.Steps = listed(v.Steps)
	return kinded(v.block(), fields(v))
}

func (v Choice) MarshalJSON() ([]byte, error) {
	type fields Choice
	v.Options = listed(v.Options)
	return kinded(v.control(), fields(v))
}

func (v Switch) MarshalJSON() ([]byte, error) {
	type fields Switch
	return kinded(v.control(), fields(v))
}

func (v Form) MarshalJSON() ([]byte, error) {
	type fields Form
	v.Rows = listed(v.Rows)
	return kinded(v.block(), fields(v))
}

func (v List) MarshalJSON() ([]byte, error) {
	type fields List
	v.Items = listed(v.Items)
	return kinded(v.block(), fields(v))
}

func soundAsks(asks Asks) error {
	switch {
	case asks.Kind == "":
	case !slices.Contains(asked, asks.Kind):
		return fmt.Errorf("an action asks %q of the owner, which is none of %v", asks.Kind, asked)
	case asks.Kind == AsksName && asks.Input == "":
		return fmt.Errorf("an action asks for a name typed, and does not say which input of its call is typed")
	case asks.Kind != AsksName && asks.Input != "":
		return fmt.Errorf("an action names the input %q as typed, and asks for no name", asks.Input)
	}
	return nil
}

func soundAside(aside Cell) error {
	switch aside.(type) {
	case nil, Text:
		return nil
	case Badge:
		return soundCell(aside)
	}
	return fmt.Errorf("an aside is a %s: it is a badge or text", aside.cell())
}

func soundStamp(stamp *Stamp) error {
	if stamp != nil && !slices.Contains(tones, stamp.Tone) {
		return fmt.Errorf("a badge has the tone %q, which is none of %v", stamp.Tone, tones)
	}
	return nil
}

func soundBlocks(blocks []Block) error {
	for _, block := range blocks {
		if err := soundBlock(block); err != nil {
			return err
		}
	}
	return nil
}

// invariant: each of them is sound before it is sent: it says its title, a tree or an empty list says what it says
// when it holds nothing, a line is added, changed or plain, a row of a tree is no deeper than a file, an item of a
// list says its words under one of the tones, and what a block holds is sound in turn.
func soundWider(block Block) error {
	switch b := block.(type) {
	case Cards:
		if b.Title == "" {
			return fmt.Errorf("cards have no title")
		}
		for _, card := range b.Cards {
			if card.Label == "" || card.Mark == "" {
				return fmt.Errorf("a card has no label or no mark")
			}
			if err := soundStamp(card.Badge); err != nil {
				return err
			}
			if card.Switch != nil {
				if card.Switch.Press == nil {
					return fmt.Errorf("the switch of the card %q makes no press", card.Label)
				}
				if err := soundAction(card.Switch.Press); err != nil {
					return err
				}
			}
			for _, figure := range card.Figures {
				if figure.Title == "" || figure.Reads == nil {
					return fmt.Errorf("a figure of the card %q has no title or reads nothing", card.Label)
				}
			}
		}
		return soundAside(b.Aside)
	case Code:
		if b.Title == "" {
			return fmt.Errorf("the lines of a file have no title")
		}
		for _, line := range b.Lines {
			if !slices.Contains(changes, line.Change) {
				return fmt.Errorf("a line of %q is %q, which is none of %v", b.Title, line.Change, changes)
			}
		}
		return soundAside(b.Aside)
	case Holds:
		if b.Title == "" {
			return fmt.Errorf("what a thing holds has no title")
		}
		for _, row := range b.Rows {
			if row.Label == "" || slices.Contains(row.Parts, nil) {
				return fmt.Errorf("a line of %q has no label, or a part of no kind", b.Title)
			}
		}
		return soundAside(b.Aside)
	case Words:
		if b.Title == "" || b.Text == "" {
			return fmt.Errorf("a paragraph has no title or no words")
		}
		return soundAside(b.Aside)
	case Browser:
		if b.None == "" || b.Sought.Label == "" {
			return fmt.Errorf("a tree does not say what it says when no row is left, or what is sought in it")
		}
		for _, row := range b.Rows {
			if row.ID == "" || row.Label == "" || row.Deep < 0 || row.Deep > 2 {
				return fmt.Errorf("a row of a tree has no id, no label, or is deeper than a file")
			}
		}
		for _, act := range b.Beside.Actions {
			if err := soundAction(act); err != nil {
				return err
			}
		}
		if err := soundStamp(b.Beside.Badge); err != nil {
			return err
		}
		return soundBlocks(b.Beside.Blocks)
	case Facts:
		if b.Title == "" {
			return fmt.Errorf("facts have no title")
		}
		for _, fact := range b.Facts {
			if fact.Label == "" {
				return fmt.Errorf("a fact of %q has no label", b.Title)
			}
			if err := soundCell(fact.Value); err != nil {
				return err
			}
		}
		return nil
	case Split:
		if err := soundBlocks(b.Main); err != nil {
			return err
		}
		return soundBlocks(b.Side)
	case Steps:
		return soundSteps(b)
	case Form:
		if b.Title == "" {
			return fmt.Errorf("a form has no title")
		}
		for _, row := range b.Rows {
			if err := soundSetting(row); err != nil {
				return err
			}
		}
		return soundAside(b.Aside)
	case Shares:
		return soundShares(b)
	case List:
		return soundList(b)
	}
	return fmt.Errorf("it is of no kind")
}

// invariant: a setting says its label and is changed with something: a choice of two options or more, exactly one of
// them picked and each a sound button, or a switch whose press is a sound button.
func soundSetting(row Setting) error {
	if row.Label == "" {
		return fmt.Errorf("a setting has no label")
	}
	switch c := row.Control.(type) {
	case Choice:
		picked := 0
		for _, option := range c.Options {
			if option.Action == nil {
				return fmt.Errorf("an option of %q makes no press", row.Label)
			}
			if err := soundAction(option.Action); err != nil {
				return err
			}
			if option.Picked {
				picked++
			}
		}
		if len(c.Options) < 2 || picked != 1 {
			return fmt.Errorf("the choice of %q has fewer than two options, or not exactly one picked", row.Label)
		}
		return nil
	case Switch:
		if c.Press == nil {
			return fmt.Errorf("the switch of %q makes no press", row.Label)
		}
		return soundAction(c.Press)
	}
	return fmt.Errorf("the setting %q is changed with nothing", row.Label)
}

// invariant: a whole cut in shares says the label of each share and of what is left, each in a unit of the list.
func soundShares(b Shares) error {
	for _, share := range append(slices.Clone(b.Parts), b.Rest) {
		if share.Label == "" {
			return fmt.Errorf("a share has no label")
		}
		if err := soundQuantity(share.Amount); err != nil {
			return err
		}
	}
	return nil
}

func soundList(b List) error {
	if b.Title == "" {
		return fmt.Errorf("a list has no title")
	}
	for _, item := range b.Items {
		if item.Label == "" || !slices.Contains(tones, item.Tone) {
			return fmt.Errorf("an item of %q has no label, or the tone %q, which is none of %v", b.Title, item.Tone, tones)
		}
		if item.Value != nil {
			if err := soundCell(item.Value); err != nil {
				return err
			}
		}
	}
	return soundAside(b.Aside)
}

// invariant: a walk says its title and has exactly one current step; each step says its label and the page it opens,
// a step behind is left in one of the tones, and the step it is on says its label and holds sound buttons.
func soundSteps(b Steps) error {
	current := 0
	for _, step := range b.Steps {
		if step.Current {
			current++
		}
	}
	if b.Title == "" || current != 1 {
		return fmt.Errorf("a walk has no title, no step, or not exactly one current step")
	}
	for _, step := range b.Steps {
		if step.Label == "" || step.Opens == "" {
			return fmt.Errorf("a step has no label or opens no page")
		}
		if step.Tone != "" && !slices.Contains(tones, step.Tone) {
			return fmt.Errorf("a step was left in the tone %q, which is none of %v", step.Tone, tones)
		}
	}
	if b.On.Label == "" {
		return fmt.Errorf("the step a walk is on has no label")
	}
	for _, act := range b.On.Actions {
		if err := soundAction(act); err != nil {
			return err
		}
	}
	return soundStamp(b.On.Badge)
}
