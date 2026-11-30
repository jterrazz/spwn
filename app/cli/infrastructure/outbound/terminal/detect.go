package terminal

import "os"

// value: who reads a stream: a person at a terminal, or a pipe, a script or an agent.
type Reader int

const (
	Pipe Reader = iota
	Person
)

// invariant: the one detection of who reads, per stream: a person when the stream is a terminal whose `TERM` is not
// `dumb`, `NO_COLOR` and `CI` are empty, and neither an agent's shell (`CLAUDECODE`) nor an agent's session
// (`SPWN_CLI_SESSION`) runs the command. Anything else is a pipe. No option picks it.
func Detect(stream *os.File) Reader {
	_, agent := os.LookupEnv("CLAUDECODE")
	_, session := os.LookupEnv("SPWN_CLI_SESSION")
	if !terminal(stream) || os.Getenv("TERM") == "dumb" || os.Getenv("NO_COLOR") != "" || os.Getenv("CI") != "" || agent || session {
		return Pipe
	}
	return Person
}

func terminal(stream *os.File) bool {
	info, err := stream.Stat()
	return err == nil && info.Mode()&os.ModeCharDevice != 0
}
