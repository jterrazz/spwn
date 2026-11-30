package page

// value: the icon a face draws beside a page in its tree, of one closed list of generic shapes: each says what it
// looks like, never which part gave the page, so a part picks one and every face draws it the same.
type Icon string

const (
	ArrowsIcon    Icon = "arrows"
	ChecklistIcon Icon = "checklist"
	DatabaseIcon  Icon = "database"
	GridIcon      Icon = "grid"
	KeyIcon       Icon = "key"
	LayersIcon    Icon = "layers"
	LinkIcon      Icon = "link"
	PlugIcon      Icon = "plug"
	PulseIcon     Icon = "pulse"
	ServerIcon    Icon = "server"
	ShapesIcon    Icon = "shapes"
	SunIcon       Icon = "sun"
)

// value: every icon a face draws, sorted.
var Icons = []Icon{ArrowsIcon, ChecklistIcon, DatabaseIcon, GridIcon, KeyIcon, LayersIcon, LinkIcon, PlugIcon, PulseIcon, ServerIcon, ShapesIcon, SunIcon}
