package contract

// value: where the configuration of the program is written, above the defaults its units declare: one file, and
// the environment. It is the only contract that reads either.
type Configuration interface {
	// invariant: the sections of the file, each its keys as written; no file is no section.
	File() (map[string]map[string]string, error)
	Variable(name string) (string, bool)
}
