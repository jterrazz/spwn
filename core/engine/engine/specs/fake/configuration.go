package fake

// value: a configuration held in memory: the sections a file would hold, and the variables an environment would.
type Configuration struct {
	Sections  map[string]map[string]string
	Variables map[string]string
}

func (c Configuration) File() (map[string]map[string]string, error) { return c.Sections, nil }

func (c Configuration) Variable(name string) (string, bool) {
	value, set := c.Variables[name]
	return value, set
}
