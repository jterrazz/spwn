package main

import (
	"context"
	"errors"
	"maps"
	"slices"
	"sync"

	guests "spwn.sh/core/machine/hypervisor/contract"
)

// value: the hypervisor as the machine brick sees it in this run: one Linux guest, `base`, to make a machine from, and
// a start that only says the machine runs, since the throwaway container already does; nothing is ever booted. Its
// channel into the guest prints the container's host key, as a guest's boot prints it, and runs nothing else.
type holder struct {
	mu      sync.Mutex
	running map[string]bool
	host    string
}

func held(host string) *holder { return &holder{running: map[string]bool{"base": false}, host: host} }

func (h *holder) Guests(context.Context) ([]guests.Guest, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	var out []guests.Guest
	for _, name := range slices.Sorted(maps.Keys(h.running)) {
		out = append(out, guests.Guest{Name: name, Running: h.running[name], Disk: 20})
	}
	return out, nil
}

func (h *holder) Start(_ context.Context, name string, _ guests.Network, _ guests.Lockdown, _ []guests.Share) error {
	return h.set(name, true)
}

func (h *holder) Stop(_ context.Context, name string) error { return h.set(name, false) }

func (h *holder) set(name string, running bool) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	if _, there := h.running[name]; !there {
		return guests.Missing.Of(name)
	}
	h.running[name] = running
	return nil
}

func (h *holder) Create(_ context.Context, name, from string) (guests.Made, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	switch _, there := h.running[from]; {
	case !there:
		return guests.Made{}, guests.Missing.Of(from)
	case h.has(name):
		return guests.Made{}, guests.Taken.Of(name)
	}
	h.running[name] = false
	return guests.Made{System: guests.Linux}, nil
}

func (h *holder) has(name string) bool {
	_, there := h.running[name]
	return there
}

func (h *holder) Delete(_ context.Context, name string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.running, name)
	return nil
}

func (h *holder) Rename(_ context.Context, from, to string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	switch running, there := h.running[from]; {
	case !there:
		return guests.Missing.Of(from)
	case running:
		return guests.Running.Of(from)
	case h.has(to):
		return guests.Taken.Of(to)
	}
	h.running[to] = false
	delete(h.running, from)
	return nil
}

func (*holder) Fetch(_ context.Context, _, source string) (guests.Made, error) {
	return guests.Made{}, guests.Unpinned.Of(source)
}

func (*holder) Console(context.Context, string, int) ([]string, error) { return nil, nil }

func (*holder) Resize(context.Context, string, guests.Size) error { return nil }

func (h *holder) Exec(_ context.Context, _ string, command []string) (guests.Ran, error) {
	if slices.Equal(command, []string{"/bin/cat", "/etc/ssh/ssh_host_ed25519_key.pub"}) {
		return guests.Ran{Output: h.host + "\n"}, nil
	}
	return guests.Ran{}, errors.New("no other command runs through the hypervisor in this run: the guest is reached by its sshd")
}

// value: the guest of this run is the throwaway container, which the dial of the run reaches at the address it was
// given, whatever address this says.
func (*holder) Located(context.Context, string) (string, error) {
	return "127.0.0.1", nil
}

func (*holder) Opened(context.Context, []string, guests.Lockdown) ([]guests.Stopped, error) {
	return nil, nil
}
