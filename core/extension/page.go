package extension

import "spwn.sh/core/kernel/page"

// value: the vocabulary of a page, under the one import an extension has: what a presenter answers, block by block.
// A document holds no route, no markup and no colour.
type (
	Document = page.Document
	Pattern  = page.Pattern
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
)

const (
	Dashboard = page.Dashboard
	Listing   = page.Listing
	Object    = page.Object
	Gallery   = page.Gallery
	Prose     = page.Prose
	Settings  = page.Settings

	Bad   = page.Bad
	Busy  = page.Busy
	New   = page.New
	OK    = page.OK
	Plain = page.Plain
	Warn  = page.Warn

	Count         = page.Count
	Gigabytes     = page.Gigabytes
	Megabytes     = page.Megabytes
	MegabytesASec = page.MegabytesASec
	Minutes       = page.Minutes
	Percent       = page.Percent
)
