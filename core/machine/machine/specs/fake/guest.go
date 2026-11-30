package fake

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"maps"
	"slices"
	"strings"
	"sync"

	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: a program as the model of a guest runs one: bytes that begin with `spwn-next ` answer the version after it,
// any other bytes are no program it can run.
func Built(version string) []byte { return []byte("spwn-next " + version + "\n") }

// value: a guest held in memory: the files of the home the engine logs in as, the host key print it answers with,
// and what it was asked. Cut keeps only the first half of what a write is handed, as a connection dropped midway;
// Lies answers a sum of other bytes; Breaks names the steps that exit 1 by their program's first word, `swap` or
// `back`; Mute answers no hello from a program put in place, as one that hangs; Leave is called when a program put in place is asked
// its version, as the caller giving up then, and a command asked under a context that ended is refused.
type Guest struct {
	Print   string
	Cut     bool
	Lies    bool
	Breaks  map[string]bool
	Mute    bool
	Leave   context.CancelFunc
	mu      sync.Mutex
	files   map[string][]byte
	asked   [][]string
	ran     []string
	swapped bool
}

func NewGuest(print string) *Guest {
	return &Guest{Print: print, files: map[string][]byte{}}
}

// value: the guest with a file laid in its home.
func (g *Guest) Lay(path string, content []byte) *Guest {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.files[path] = content
	return g
}

// value: the files of its home, by path.
func (g *Guest) Files() map[string][]byte {
	g.mu.Lock()
	defer g.mu.Unlock()
	return maps.Clone(g.files)
}

// value: every command it was asked, in order.
func (g *Guest) Asked() [][]string {
	g.mu.Lock()
	defer g.mu.Unlock()
	return slices.Clone(g.asked)
}

// value: every path it ran as a program, in order.
func (g *Guest) Ran() []string {
	g.mu.Lock()
	defer g.mu.Unlock()
	return slices.Clone(g.ran)
}

// invariant: the model answers the words of the program's steps alone, as `domain` writes them; any other command
// exits 127, as a shell does for a program it does not have.
func (g *Guest) Run(ctx context.Context, words []string, input []byte) (gateway.Said, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return gateway.Said{}, err
	}
	g.asked = append(g.asked, slices.Clone(words))
	switch {
	case slices.Equal(words, domain.Hello()):
		return g.hello()
	case slices.Equal(words, domain.Write()):
		if g.Cut {
			input = input[:len(input)/2]
		}
		g.files[domain.Staged] = slices.Clone(input)
		return gateway.Said{}, nil
	case slices.Equal(words, domain.Sum("linux")), slices.Equal(words, domain.Sum("macos")):
		staged, there := g.files[domain.Staged]
		if !there {
			return gateway.Said{Errors: "no such file\n", Exit: 1}, nil
		}
		if g.Lies {
			staged = append(slices.Clone(staged), '!')
		}
		sum := sha256.Sum256(staged)
		return gateway.Said{Output: hex.EncodeToString(sum[:]) + "  " + domain.Staged + "\n"}, nil
	case slices.Equal(words, domain.Swap()):
		if g.Breaks["swap"] {
			return gateway.Said{Errors: "mv: cannot move\n", Exit: 1}, nil
		}
		if current, there := g.files[domain.ProgramPath]; there {
			g.files[domain.Before] = current
		}
		g.files[domain.ProgramPath] = g.files[domain.Staged]
		delete(g.files, domain.Staged)
		g.swapped = true
		return gateway.Said{}, nil
	case slices.Equal(words, domain.Replace()):
		g.files[domain.ProgramPath] = g.files[domain.Staged]
		delete(g.files, domain.Staged)
		g.swapped = true
		return gateway.Said{}, nil
	case slices.Equal(words, domain.Back()):
		if g.Breaks["back"] {
			return gateway.Said{Errors: "mv: cannot move\n", Exit: 1}, nil
		}
		if before, there := g.files[domain.Before]; there {
			g.files[domain.ProgramPath] = before
			delete(g.files, domain.Before)
		} else {
			delete(g.files, domain.ProgramPath)
		}
		return gateway.Said{}, nil
	case slices.Equal(words, domain.Discard()):
		delete(g.files, domain.Staged)
		return gateway.Said{}, nil
	}
	return gateway.Said{Errors: "sh: " + words[0] + ": not found\n", Exit: 127}, nil
}

func (g *Guest) hello() (gateway.Said, error) {
	g.ran = append(g.ran, domain.ProgramPath)
	program, there := g.files[domain.ProgramPath]
	switch {
	case !there:
		return gateway.Said{Errors: "sh: " + domain.ProgramPath + ": not found\n", Exit: 127}, nil
	case g.swapped && g.Mute:
		return gateway.Said{}, errors.New("the hello was cut by its time")
	case g.swapped && g.Leave != nil:
		g.Leave()
		return gateway.Said{}, context.Canceled
	}
	version, runs := strings.CutPrefix(string(program), "spwn-next ")
	if !runs {
		return gateway.Said{Errors: "exec format error\n", Exit: 126}, nil
	}
	return gateway.Said{Output: version}, nil
}

func (*Guest) Close() error { return nil }

// value: the guests of a Mac held in memory, by the machine's name: the print pinned for each on this Mac, and each
// guest answering with its own print; the dials made, by name.
type Guests struct {
	Pins   map[string]string
	Of     map[string]*Guest
	mu     sync.Mutex
	dialed []string
	pinned []string
}

// invariant: a dial is answered only when the guest of that name answers with the print dialed under, as ssh holds
// the host key to its pin; any other answer is refused before anything runs there.
func (g *Guests) Port() gateway.Guests {
	return gateway.Guests{
		Pinned: func(_ context.Context, name string) (string, error) {
			g.mu.Lock()
			defer g.mu.Unlock()
			g.pinned = append(g.pinned, name)
			return g.Pins[name], nil
		},
		Dial: func(_ context.Context, name, fingerprint string) (gateway.Shell, error) {
			g.mu.Lock()
			defer g.mu.Unlock()
			g.dialed = append(g.dialed, name)
			guest, there := g.Of[name]
			switch {
			case !there:
				return nil, errors.New("no route to the guest")
			case guest.Print != fingerprint:
				return nil, errors.New("the guest answered with another host key than the one pinned for it")
			}
			return guest, nil
		},
	}
}

// value: the names whose pin was read, and the ones dialed, in order.
func (g *Guests) Reached() (pinned, dialed []string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	return slices.Clone(g.pinned), slices.Clone(g.dialed)
}
