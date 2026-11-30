package desktop

import (
	"context"
	"errors"
	"os/exec"
	"strings"
)

// value: the desktop app as the command line starts it: through the program that opens an app on macOS, or the one
// the configuration names in its place, handed the same words, and the name macOS knows the app by.
type Opener struct {
	Program string
	App     string
}

// invariant: the app is opened by its name; in the background it is not brought to the front and opens hidden, so no
// window shows. What the program said when it refused is the error, word for word.
func (o Opener) Open(ctx context.Context, background bool) error {
	words := []string{"-a", o.App}
	if background {
		words = []string{"-g", "-j", "-a", o.App}
	}
	said, err := exec.CommandContext(ctx, o.Program, words...).CombinedOutput()
	if err == nil {
		return nil
	}
	if text := strings.TrimSpace(string(said)); text != "" {
		return errors.New(text)
	}
	return err
}
