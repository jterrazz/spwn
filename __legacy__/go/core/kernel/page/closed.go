package page

import "spwn.sh/core/kernel/schema"

// invariant: every closed list a page puts on the wire is declared here, whole: the words of each named text and the
// variants of each interface, so that a word or a variant added moves the mark of every channel that carries a page.
var Closed = []schema.Closed{
	schema.WordsOf(Bad, Busy, New, OK, Plain, Warn),
	schema.WordsOf(Bytes, Cores, Count, Days, Gigabytes, Hours, Kilobytes, Megabytes, MegabytesASec, Minutes, Milliseconds, Percent, Seconds, Terabytes),
	schema.WordsOf(Icons...),
	schema.WordsOf(Patterns...),
	schema.VariantsOf[Block]("kind", Notice{}, Tiles{}, Briefs{}, Table{}, Cards{}, Code{}, Holds{}, Words{}, Browser{}, Facts{}, Split{}, Steps{}, Form{}, Shares{}, List{}),
	schema.VariantsOf[Preview]("kind", Rest{}, Screen{}, Trend{}, Swatches{}, Glyphs{}, Sketch{}),
	schema.VariantsOf[Control]("kind", Choice{}, Switch{}),
	schema.VariantsOf[Part]("kind", Chip{}, Word{}),
	schema.VariantsOf[Button]("kind", Ask{}, Open{}),
	schema.VariantsOf[Cell]("kind", Pressed{}, Amount{}, Meter{}, Spark{}, Instant{}, Badge{}, Duration{}, Named{}, Text{}),
	schema.VariantsOf[Reading]("kind", Measured{}, Said{}),
	schema.VariantsOf[Read]("state", Unanswered{}, Answered{}, Refusal{}, Absent{}, Loading{}),
	schema.VariantsOf[Outcome]("state", Done{}, Refused{}),
}
