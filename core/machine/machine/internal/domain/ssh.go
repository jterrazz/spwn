package domain

import (
	"slices"
	"strings"
)

// value: a machine of this Mac as the owner's ssh reaches it: its name, the host it is written as, and its host key
// as its record pins it, `ssh-ed25519` then its key.
type Reachable struct {
	Name, HostKey string
}

// value: where the files the owner's ssh reads lie, by their whole paths: the program that carries a session, the
// agent's socket, the device key's public file, and Spwn's own known hosts.
type Places struct {
	Program, Agent, Device, Known string
}

// invariant: each machine pinned of those handed gets one block, by its bare name, which ssh reaches only through the
// program's `internal pipe`, offering the device key through Spwn's agent alone, no password and no forwarding, and
// holding the host key to the pin: Spwn's own known hosts and no other, the key checked strictly, never updated. The
// file ends with `Host *`, so the lines after the `Include` of the owner's file read as they did before it.
func Config(machines []Reachable, at Places) string {
	var b strings.Builder
	for _, m := range Pinned(machines) {
		b.WriteString("Host " + m.Name + "\n")
		for _, line := range [][2]string{
			{"HostName", m.Name},
			{"HostKeyAlias", m.Name},
			{"User", "admin"},
			{"ProxyCommand", quoted(at.Program) + " internal pipe %h"},
			{"IdentityAgent", quoted(at.Agent)},
			{"IdentityFile", quoted(at.Device)},
			{"IdentitiesOnly", "yes"},
			{"PasswordAuthentication", "no"},
			{"KbdInteractiveAuthentication", "no"},
			{"ForwardAgent", "no"},
			{"UserKnownHostsFile", quoted(at.Known)},
			{"GlobalKnownHostsFile", "none"},
			{"StrictHostKeyChecking", "yes"},
			{"UpdateHostKeys", "no"},
			{"CheckHostIP", "no"},
			{"HostKeyAlgorithms", "ssh-ed25519"},
		} {
			b.WriteString("  " + line[0] + " " + line[1] + "\n")
		}
	}
	b.WriteString("Host *\n")
	return b.String()
}

// value: the line of Spwn's known hosts for each machine pinned.
func KnownHosts(machines []Reachable) string {
	var b strings.Builder
	for _, m := range Pinned(machines) {
		b.WriteString(m.Name + " " + m.HostKey + "\n")
	}
	return b.String()
}

// value: the machines pinned, by their names.
func Pinned(machines []Reachable) []Reachable {
	var pinned []Reachable
	for _, m := range machines {
		if m.HostKey != "" {
			pinned = append(pinned, m)
		}
	}
	slices.SortFunc(pinned, func(a, b Reachable) int { return strings.Compare(a.Name, b.Name) })
	return pinned
}

// value: the machines whose name the owner's file does not declare: those the file his `Include` reads holds a block
// of, so a name he declares keeps his settings for his own ssh.
func Undeclared(machines []Reachable, his []string) []Reachable {
	var kept []Reachable
	for _, m := range machines {
		if !slices.Contains(his, m.Name) {
			kept = append(kept, m)
		}
	}
	return kept
}

// value: every name a `Host` line of the owner's file declares, a pattern included, whatever case its keyword is
// written in; Spwn's own block in it declares none, since it holds an `Include` alone.
func Declared(his string) []string {
	var names []string
	for _, line := range strings.Split(his, "\n") {
		fields := strings.Fields(strings.ReplaceAll(line, "=", " "))
		if len(fields) < 2 || !strings.EqualFold(fields[0], "Host") {
			continue
		}
		for _, name := range fields[1:] {
			names = append(names, strings.Trim(name, `"`))
		}
	}
	return names
}

// value: the one line of the block led in the owner's file: the `Include` of the file Spwn writes for it.
func Include(config string) string {
	return "Include " + quoted(config)
}

// invariant: ssh hands a ProxyCommand to a shell, and reads an option's value whole only in double quotes, so a path
// with a space is one word only once quoted; a quote, a backslash, a dollar or a backtick in it is escaped.
func quoted(s string) string {
	var out strings.Builder
	out.WriteByte('"')
	for _, r := range s {
		if strings.ContainsRune(`\"$`+"`", r) {
			out.WriteByte('\\')
		}
		out.WriteRune(r)
	}
	out.WriteByte('"')
	return out.String()
}
