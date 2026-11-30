package extension

import "spwn.sh/core/kernel/page"

// value: the vocabulary of a page, under the one import an extension has: what a presenter answers, block by block.
// A document holds no route, no markup and no colour.
type (
	Document = page.Document
	Pattern  = page.Pattern
	Icon     = page.Icon
	Block    = page.Block
	Notice   = page.Notice
	Tiles    = page.Tiles
	Tile     = page.Tile
	Briefs   = page.Briefs
	Brief    = page.Brief
	Table    = page.Table
	Cell     = page.Cell
	Pressed  = page.Pressed
	Amount   = page.Amount
	Meter    = page.Meter
	Spark    = page.Spark
	Instant  = page.Instant
	Badge    = page.Badge
	Duration = page.Duration
	Named    = page.Named
	Text     = page.Text
	Reading  = page.Reading
	Measured = page.Measured
	Said     = page.Said
	Quantity = page.Quantity
	Series   = page.Series
	Button   = page.Button
	Ask      = page.Ask
	Open     = page.Open
	Pick     = page.Pick
	Option   = page.Option
	Tone     = page.Tone
	Unit     = page.Unit
	Asks     = page.Asks
	Stamp    = page.Stamp
	Cards    = page.Cards
	Card     = page.Card
	Shares   = page.Shares
	Share    = page.Share
	Figure   = page.Figure
	Preview  = page.Preview
	Rest     = page.Rest
	Screen   = page.Screen
	Trend    = page.Trend
	Swatches = page.Swatches
	Glyphs   = page.Glyphs
	Sketch   = page.Sketch
	Code     = page.Code
	Written  = page.Written
	Holds    = page.Holds
	Held     = page.Held
	Part     = page.Part
	Chip     = page.Chip
	Word     = page.Word
	Words    = page.Words
	Browser  = page.Browser
	Twig     = page.Twig
	Waits    = page.Waits
	Panel    = page.Panel
	Sought   = page.Sought
	Facts    = page.Facts
	Fact     = page.Fact
	Split    = page.Split
	Steps    = page.Steps
	Stage    = page.Stage
	Stepped  = page.Stepped
	Field    = page.Field
	Form     = page.Form
	Setting  = page.Setting
	Control  = page.Control
	Choice   = page.Choice
	Choosing = page.Choosing
	Switch   = page.Switch
	List     = page.List
	Item     = page.Item
)

const (
	Dashboard = page.Dashboard
	Listing   = page.Listing
	Object    = page.Object
	Gallery   = page.Gallery
	Prose     = page.Prose
	Settings  = page.Settings

	ArrowsIcon    = page.ArrowsIcon
	ChecklistIcon = page.ChecklistIcon
	DatabaseIcon  = page.DatabaseIcon
	GridIcon      = page.GridIcon
	KeyIcon       = page.KeyIcon
	LayersIcon    = page.LayersIcon
	LinkIcon      = page.LinkIcon
	PlugIcon      = page.PlugIcon
	PulseIcon     = page.PulseIcon
	ServerIcon    = page.ServerIcon
	ShapesIcon    = page.ShapesIcon
	SunIcon       = page.SunIcon

	Bad   = page.Bad
	Busy  = page.Busy
	New   = page.New
	OK    = page.OK
	Plain = page.Plain
	Warn  = page.Warn

	AsksNothing = page.AsksNothing
	AsksYes     = page.AsksYes
	AsksName    = page.AsksName

	LineAdded   = page.LineAdded
	LineChanged = page.LineChanged
	LinePlain   = page.LinePlain

	Count         = page.Count
	Gigabytes     = page.Gigabytes
	Megabytes     = page.Megabytes
	MegabytesASec = page.MegabytesASec
	Minutes       = page.Minutes
	Percent       = page.Percent
)

// value: every icon a page may say, sorted.
var Icons = page.Icons

// value: the page a row opens for a machine it names: the machine's place in the tree, as the tree names it.
func MachinePlace(machine string) string {
	return page.MachinePlace(machine)
}
