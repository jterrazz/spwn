package application

import (
	"archive/tar"
	"bytes"
	"cmp"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"path"
	"strconv"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the most bytes the files a copy carries may hold, the most files and folders a folder copied may hold, and
// the bytes one read of a machine's file answers at most.
const (
	mostCopied  = 256 << 20
	mostEntries = 10000
	chunk       = 512 << 10
)

// value: the owner's home as a copy reaches it: its absolute path, and the door of its files, which follows no link.
type Home struct {
	Path  string
	Files system.Files
}

// value: what a copy needs: the machines, to find the ones it names; the way into them, under the host key pinned for
// each; the owner's home; and the folder a path of this Mac that is not absolute is read from. With no way in, the
// machines are the released Spwn's, and no copy reaches one.
type Copier struct {
	Machines Machines
	Guests   *gateway.Guests
	Home     func(ctx context.Context) (Home, error)
	Project  string
}

// value: one end of a copy: a machine and a path in it, or a path of this Mac below the home.
type end struct {
	machine string
	path    string
}

// value: what a copy carries: a file, its bytes, or a folder, the archive of the folders and files it holds, each by
// a clean path below it; the name it was read by, and the bytes its files hold.
type load struct {
	name   string
	bytes  []byte
	folder bool
	size   int
}

// invariant: a copy reads its source whole, a file or a folder, held to its bounds, then writes it at its destination,
// and never touches what is there unless it is asked (`--overwrite`), when what is there, a file or a folder, is
// replaced whole, never merged, and only once what came has landed whole beside it: a file of this Mac is written
// through the door of the home; a file of a machine by its user `admin`, never root. A folder carries folders and files alone, each by a clean
// path below it: a link, a device or a path that climbs out refuses the whole copy before anything is written on this
// Mac. A machine is reached only running, made by Spwn, through the dial under the host key its record pins; this Mac
// only below the home, never a link, the home whole, or a folder whose name starts with a dot or Library at its top,
// where keys and the files of each Spwn live.
func (c Copier) Copy(ctx context.Context, in contract.CopyInput) (contract.Copied, error) {
	from, err := c.end(ctx, in.Source)
	if err != nil {
		return contract.Copied{}, err
	}
	to, err := c.end(ctx, in.Destination)
	if err != nil {
		return contract.Copied{}, err
	}
	if from.machine == "" && to.machine == "" {
		return contract.Copied{}, contract.BadPath.Of(in.Destination + ": a copy has a machine at one end")
	}
	read, err := c.read(ctx, from)
	if err != nil {
		return contract.Copied{}, err
	}
	landed, err := c.write(ctx, to, read, in.Overwrite == "true")
	if err != nil {
		return contract.Copied{}, err
	}
	return contract.Copied{Source: in.Source, Destination: landed, Bytes: read.size}, nil
}

// invariant: `<machine>:<path>` names a machine that runs, made by Spwn and pinned; a path with no machine is of this
// Mac, below the home, a path that is not absolute read from the project.
func (c Copier) end(ctx context.Context, raw string) (end, error) {
	machine, at, onMachine := strings.Cut(raw, ":")
	if !onMachine || strings.Contains(machine, "/") {
		return c.mac(ctx, raw)
	}
	found, err := c.Machines.find(ctx, machine)
	if err != nil {
		return end{}, err
	}
	if c.Guests == nil {
		return end{}, contract.Released.Of(found.Name)
	}
	if err := domain.Runs(found); err != nil {
		return end{}, err
	}
	if at == "" || strings.ContainsRune(at, 0) {
		return end{}, contract.BadPath.Of(raw)
	}
	return end{machine: found.Name, path: homed(at)}, nil
}

// value: a path of a machine as the scripts are handed it: `~` and a path below it written from the user's home,
// which a path that is not absolute is read from.
func homed(at string) string {
	if at == "~" {
		return "."
	}
	if below, inside := strings.CutPrefix(at, "~/"); inside {
		return cmp.Or(below, ".")
	}
	return at
}

// value: where a machine's file landed, as a script prints it: by `~/` and its path from the user's home when it is
// not absolute.
func landed(machine, said string) string {
	said = strings.TrimSpace(said)
	if !path.IsAbs(said) {
		said = "~/" + said
	}
	return machine + ":" + said
}

func (c Copier) mac(ctx context.Context, raw string) (end, error) {
	if c.Home == nil {
		return end{}, contract.BadPath.Of(raw)
	}
	home, err := c.Home(ctx)
	if err != nil {
		return end{}, contract.BadPath.Because(raw, err)
	}
	full := raw
	if !path.IsAbs(raw) && path.IsAbs(c.Project) {
		full = path.Join(c.Project, raw)
	}
	below, inside := strings.CutPrefix(path.Clean(full), strings.TrimSuffix(home.Path, "/")+"/")
	if !path.IsAbs(full) || !inside || !domain.Copied(below) {
		return end{}, contract.BadPath.Of(raw)
	}
	under, err := home.Files.Under(ctx, below, domain.Unshared)
	if err != nil || under {
		return end{}, contract.BadPath.Of(raw)
	}
	return end{path: below}, nil
}

func (c Copier) read(ctx context.Context, from end) (load, error) {
	if from.machine == "" {
		home, err := c.Home(ctx)
		if err != nil {
			return load{}, contract.BadPath.Because(from.path, err)
		}
		read, err := packed(ctx, home.Files, from.path)
		if err != nil {
			return load{}, contract.BadPath.Because(from.path, err)
		}
		return read, nil
	}
	name := path.Base(strings.TrimSuffix(from.path, "/"))
	if name == "." || name == "~" || name == "/" || name == ".." {
		return load{}, contract.BadPath.Of(from.machine + ":" + from.path + ": a copy names what it reads, never the home or the root whole")
	}
	shell, err := c.dial(ctx, from.machine)
	if err != nil {
		return load{}, err
	}
	defer func() { _ = shell.Close() }()
	said, err := shell.Run(ctx, []string{"sh", "-c", packer, "sh", from.path}, nil)
	switch {
	case err != nil:
		return load{}, contract.Unreached.Because(from.machine, err)
	case said.Exit == noFile:
		return load{}, contract.BadPath.Of(from.machine + ":" + from.path)
	case said.Exit == aFile:
		read, err := c.chunks(ctx, shell, from.machine, from.path)
		return load{name: name, bytes: read, size: len(read)}, err
	case said.Exit != 0:
		return load{}, contract.HostFailed.Because(from.machine, errors.New(strings.TrimSpace(said.Errors)))
	}
	read, err := c.chunks(ctx, shell, from.machine, said.Output)
	if _, gone := shell.Run(ctx, []string{"rm", "-f", "--", said.Output}, nil); err == nil && gone != nil {
		err = contract.Unreached.Because(from.machine, gone)
	}
	if err != nil {
		return load{}, err
	}
	size, err := held(read)
	if err != nil {
		return load{}, contract.BadPath.Because(from.machine+":"+from.path, err)
	}
	return load{name: name, bytes: read, folder: true, size: size}, nil
}

// value: a file of a machine, read whole in parts of 512 KiB, held to the bound of a copy.
func (c Copier) chunks(ctx context.Context, shell gateway.Shell, machine, at string) ([]byte, error) {
	var read []byte
	for part := 0; ; part++ {
		said, err := shell.Run(ctx, []string{"sh", "-c", reader, "sh", at, strconv.Itoa(part)}, nil)
		switch {
		case err != nil:
			return nil, contract.Unreached.Because(machine, err)
		case said.Exit == noFile:
			return nil, contract.BadPath.Of(machine + ":" + at)
		case said.Exit != 0:
			return nil, contract.HostFailed.Because(machine, errors.New(strings.TrimSpace(said.Errors)))
		}
		read = append(read, said.Output...)
		if len(read) > mostCopied {
			return nil, contract.BadPath.Of(machine + ":" + at + ": past " + strconv.Itoa(mostCopied>>20) + " MB")
		}
		if len(said.Output) < chunk {
			return read, nil
		}
	}
}

func (c Copier) write(ctx context.Context, to end, carried load, overwrite bool) (string, error) {
	if to.machine == "" {
		home, err := c.Home(ctx)
		if err != nil {
			return "", contract.BadPath.Because(to.path, err)
		}
		at := to.path
		if isFolder(ctx, home.Files, at) {
			at = path.Join(at, carried.name)
		}
		if err := unpacked(ctx, home.Files, at, carried, overwrite); err != nil {
			if is(err, contract.Exists) {
				return "", contract.Exists.Of(path.Join(home.Path, at))
			}
			return "", contract.BadPath.Because(path.Join(home.Path, at), err)
		}
		return path.Join(home.Path, at), nil
	}
	shell, err := c.dial(ctx, to.machine)
	if err != nil {
		return "", err
	}
	defer func() { _ = shell.Close() }()
	keep, kind := "keep", "file"
	if overwrite {
		keep = "replace"
	}
	if carried.folder {
		kind = "folder"
	}
	said, err := shell.Run(ctx, []string{"sh", "-c", writer, "sh", to.path, carried.name, keep, kind}, carried.bytes)
	switch {
	case err != nil:
		return "", contract.Unreached.Because(to.machine, err)
	case said.Exit == taken:
		return "", contract.Exists.Of(landed(to.machine, said.Output))
	case said.Exit != 0:
		return "", contract.HostFailed.Because(to.machine, errors.New(strings.TrimSpace(said.Errors)))
	}
	return landed(to.machine, said.Output), nil
}

// invariant: a machine is dialed only under the host key its record pins; one with none is `machine.unpinned`.
func (c Copier) dial(ctx context.Context, name string) (gateway.Shell, error) {
	pin, err := c.Guests.Pinned(ctx, name)
	if err != nil {
		return nil, contract.Unpinned.Because(name, err)
	}
	if pin == "" {
		return nil, contract.Unpinned.Of(name)
	}
	shell, err := c.Guests.Dial(ctx, name, pin)
	if err != nil {
		return nil, contract.Unreached.Because(name, err)
	}
	return shell, nil
}

// value: a file or a folder of the home, read through the door, which follows no link: a folder as the archive of the
// folders and files below it, held to the bounds of a copy.
func packed(ctx context.Context, files system.Files, at string) (load, error) {
	if !isFolder(ctx, files, at) {
		read, err := files.Read(ctx, at, mostCopied)
		return load{name: path.Base(at), bytes: read.Bytes, size: len(read.Bytes)}, err
	}
	var archive bytes.Buffer
	w := tar.NewWriter(&archive)
	size, entries := 0, 0
	var walk func(below string) error
	walk = func(below string) error {
		names, err := files.List(ctx, path.Join(at, below))
		if err != nil {
			return err
		}
		for _, name := range names {
			inner := path.Join(below, name)
			if entries++; entries > mostEntries {
				return contract.BadPath.Of(at + ": past " + strconv.Itoa(mostEntries) + " files and folders")
			}
			if isFolder(ctx, files, path.Join(at, inner)) {
				if err := w.WriteHeader(&tar.Header{Typeflag: tar.TypeDir, Name: inner + "/", Mode: 0o755}); err != nil {
					return err
				}
				if err := walk(inner); err != nil {
					return err
				}
				continue
			}
			read, err := files.Read(ctx, path.Join(at, inner), mostCopied-size)
			if err != nil {
				return err
			}
			size += len(read.Bytes)
			if err := w.WriteHeader(&tar.Header{Typeflag: tar.TypeReg, Name: inner, Mode: 0o644, Size: int64(len(read.Bytes))}); err != nil {
				return err
			}
			if _, err := w.Write(read.Bytes); err != nil {
				return err
			}
		}
		return nil
	}
	if err := walk(""); err != nil {
		return load{}, err
	}
	if err := w.Close(); err != nil {
		return load{}, err
	}
	return load{name: path.Base(at), bytes: archive.Bytes(), folder: true, size: size}, nil
}

// value: the bytes the files of an archive hold, once every entry of it is a folder or a file under a clean path
// below it, and it holds no more than a copy is bounded to.
func held(archive []byte) (int, error) {
	size, entries := 0, 0
	counted := func(string, *tar.Header, io.Reader) error {
		if entries++; entries > mostEntries {
			return contract.BadPath.Of("past " + strconv.Itoa(mostEntries) + " files and folders")
		}
		return nil
	}
	err := entered(archive, counted, func(name string, header *tar.Header, content io.Reader) error {
		if err := counted(name, header, content); err != nil {
			return err
		}
		if size += int(header.Size); size > mostCopied {
			return contract.BadPath.Of("past " + strconv.Itoa(mostCopied>>20) + " MB")
		}
		return nil
	})
	return size, err
}

// invariant: each entry of an archive is handed by its clean path below the folder, a folder to the first, a file to
// the second; its root is skipped, and a link, a device, or a path absolute or that climbs out refuses it whole.
func entered(archive []byte, folder, file func(name string, header *tar.Header, content io.Reader) error) error {
	entries := tar.NewReader(bytes.NewReader(archive))
	for {
		header, err := entries.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		name := path.Clean(strings.TrimSuffix(header.Name, "/"))
		if path.IsAbs(name) || name == ".." || strings.HasPrefix(name, "../") || strings.ContainsRune(name, 0) {
			return contract.BadPath.Of(header.Name + ": climbs out of the folder")
		}
		switch header.Typeflag {
		case tar.TypeDir:
			if name != "." {
				err = folder(name, header, nil)
			}
		case tar.TypeReg:
			err = file(name, header, entries)
		default:
			err = contract.BadPath.Of(header.Name + ": neither a folder nor a file, a link or a device")
		}
		if err != nil {
			return err
		}
	}
}

// invariant: without `--overwrite`, nothing there is touched: a file lands only where no file was seen, and a folder
// lands whole at a name nothing holds, or nothing lands. With it, what is there, a file or a folder, is replaced
// whole: a file over a file is one write over the one seen; anything else lands whole beside it first, under a name
// of its own, then trades places with it in one step, and only then is the old one taken away, so a copy cut short
// leaves the old one whole where it was. An archive is judged whole before the first write, so a folder that holds a
// link writes nothing.
func unpacked(ctx context.Context, files system.Files, at string, carried load, overwrite bool) error {
	if carried.folder {
		if _, err := held(carried.bytes); err != nil {
			return err
		}
	}
	folder := isFolder(ctx, files, at)
	there, err := files.Read(ctx, at, mostCopied)
	switch {
	case !folder && absent(err):
		return land(ctx, files, at, carried, system.Seen{})
	case !overwrite:
		return contract.Exists.Of(at)
	case !folder && err != nil:
		return err
	case !folder && !carried.folder:
		return land(ctx, files, at, carried, there.Seen)
	}
	random := make([]byte, 8)
	_, _ = rand.Read(random)
	beside := path.Join(path.Dir(at), "."+path.Base(at)+".spwn-copy-"+hex.EncodeToString(random))
	if err := land(ctx, files, beside, carried, system.Seen{}); err != nil {
		return err
	}
	if err := files.Exchange(ctx, beside, at); err != nil {
		return errors.Join(err, gone(ctx, files, beside, carried.folder))
	}
	return gone(ctx, files, beside, folder)
}

// value: a file or a folder landed whole at a name: a file written over the one seen, or where none is when nothing
// was seen; a folder unpacked at a name nothing holds, the folder above it made first.
func land(ctx context.Context, files system.Files, at string, carried load, seen system.Seen) error {
	if !carried.folder {
		if err := files.Write(ctx, at, carried.bytes, 0o600, seen); err != nil {
			if is(err, system.Changed) {
				return contract.Exists.Of(at)
			}
			return err
		}
		return nil
	}
	if above := path.Dir(at); above != "." {
		if err := files.Make(ctx, above); err != nil {
			return err
		}
	}
	archive, entries, err := repacked(carried.bytes)
	if err != nil {
		return err
	}
	if entries == 0 {
		return files.Make(ctx, at)
	}
	err = files.Unpack(ctx, archive, at, system.Bounds{Most: mostCopied, MostEach: mostCopied, Entries: mostEntries})
	if is(err, system.Taken) {
		return contract.Exists.Of(at)
	}
	return err
}

// value: an archive written again as the door unpacks one: each entry under its clean path below the folder, the
// folder itself left out, and how many entries it holds.
func repacked(archive []byte) ([]byte, int, error) {
	var again bytes.Buffer
	w := tar.NewWriter(&again)
	entries := 0
	err := entered(archive, func(name string, _ *tar.Header, _ io.Reader) error {
		entries++
		return w.WriteHeader(&tar.Header{Typeflag: tar.TypeDir, Name: name + "/", Mode: 0o755})
	}, func(name string, header *tar.Header, content io.Reader) error {
		entries++
		if err := w.WriteHeader(&tar.Header{Typeflag: tar.TypeReg, Name: name, Mode: 0o644, Size: header.Size}); err != nil {
			return err
		}
		_, err := io.Copy(w, content)
		return err
	})
	if err == nil {
		err = w.Close()
	}
	return again.Bytes(), entries, err
}

// value: what stands beside the destination taken away: what was replaced, once what came traded places with it, or
// what came, when the trade failed; a folder whole, a file only as it is read now.
func gone(ctx context.Context, files system.Files, at string, folder bool) error {
	if folder {
		return files.Erase(ctx, at)
	}
	read, err := files.Read(ctx, at, mostCopied)
	if err != nil {
		return err
	}
	return files.Remove(ctx, at, read.Seen)
}

func isFolder(ctx context.Context, files system.Files, at string) bool {
	_, err := files.Identity(ctx, at)
	return err == nil
}

// value: the statuses the scripts end with when the path is not there to read, when one is there to keep, and when
// the path read is a file, which is read as it is.
const (
	noFile = 20
	taken  = 21
	aFile  = 23
)

// value: the path of a machine as the scripts read it: one that is not absolute from the user's home.
const placed = `p=$1
case $p in "."|"") p=$HOME ;; "./"*) p=$HOME/${p#./} ;; /*) ;; *) p=$HOME/$p ;; esac
`

// value: what a source of a machine is: a file ends 23 and is read as it is; a folder is archived whole into a file
// of its own, whose path is printed; nothing there ends 20.
const packer = placed + `[ -f "$p" ] && exit 23
[ -d "$p" ] || exit 20
t=$(mktemp) || exit 1
(cd "$p" && tar -cf - .) >"$t" || { rm -f "$t"; exit 1; }
printf %s "$t"`

// value: one read of a machine's file, its part of 512 KiB by its number; a path that is no file ends 20.
const reader = placed + `[ -f "$p" ] || exit 20
exec dd if="$p" bs=524288 skip="$2" count=1 2>/dev/null`

// value: one write of a machine's file or folder from its input, into a folder there under the name it was read by.
// With keep, anything there, a link included, ends 21 and is never touched: a folder lands in one it makes itself,
// which fails when anything took the name, and a file is made by the shell's own noclobber, closing the race. With
// replace, what came lands whole in a folder of its own beside the name first; then a file over a file is one rename,
// and anything else there is renamed aside, what came renamed in, and only then is the old one taken away, put back
// when the second rename fails. It prints where it landed, by its path from the user's home when it is below it.
const writer = placed + `[ -d "$p" ] && p=${p%/}/$2
said() { case $p in "$HOME"/*) printf %s "${p#"$HOME"/}" ;; *) printf %s "$p" ;; esac; }
there() { [ -e "$p" ] || [ -L "$p" ]; }
if [ "$3" = keep ] && there; then said; exit 21; fi
d=$(dirname -- "$p")
if [ "$4" = folder ]; then mkdir -p -- "$d" || exit 1; fi
if [ "$3" = keep ]; then
  if [ "$4" = folder ]; then
    mkdir -- "$p" 2>/dev/null || { said; exit 21; }
    tar -xf - -C "$p" || exit 1
  else
    set -C
    cat >"$p" || exit 1
  fi
  said; exit 0
fi
t=$(mktemp -d "$d/.spwn-copy.XXXXXX") || exit 1
trap 'rm -rf -- "$t"' EXIT
if [ "$4" = folder ]; then
  mkdir -- "$t/new" && tar -xf - -C "$t/new" || exit 1
else
  cat >"$t/new" || exit 1
fi
if [ "$4" = file ] && [ -f "$p" ] && [ ! -L "$p" ]; then
  mv -f -- "$t/new" "$p" || exit 1
elif there; then
  mv -- "$p" "$t/old" || exit 1
  if ! mv -- "$t/new" "$p"; then mv -- "$t/old" "$p"; exit 1; fi
else
  mv -- "$t/new" "$p" || exit 1
fi
said`

func absent(err error) bool {
	return is(err, system.NoFile) || is(err, system.NoFolder)
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}
