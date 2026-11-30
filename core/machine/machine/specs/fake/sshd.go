package fake

import (
	"archive/tar"
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"spwn.sh/core/machine/machine/internal/application/gateway"
)

// value: the bytes one read of a guest's file answers, as `dd bs=524288` reads them.
const part = 512 << 10

// value: a guest's sshd as the proofs stand it, a folder its user's home: the scripts a copy sends answered in Go as a
// shell of Linux answers them, told apart by the words they are handed; the scripts themselves are proved against a
// real sshd by the sshd story, `specs/adapters/sshd`. A link stands in the archive of a folder as the link it is.
type Sshd struct{ Home string }

func (Sshd) Close() error { return nil }

func (g Sshd) Run(_ context.Context, words []string, input []byte) (gateway.Said, error) {
	if len(words) > 2 && words[0] == "rm" {
		for _, name := range words[2:] {
			if name != "--" {
				_ = os.RemoveAll(name)
			}
		}
		return gateway.Said{}, nil
	}
	if len(words) < 5 || words[0] != "sh" || words[1] != "-c" {
		return gateway.Said{}, errors.New("this guest answers the scripts of a copy alone")
	}
	args := words[4:]
	switch len(args) {
	case 1:
		return g.packed(g.placed(args[0]))
	case 2:
		return g.read(g.placed(args[0]), args[1])
	case 4:
		return g.written(g.placed(args[0]), args[1], args[2] == "keep", args[3] == "folder", input)
	}
	return gateway.Said{}, errors.New("no script of a copy is handed these words")
}

func (g Sshd) placed(p string) string {
	switch {
	case p == "." || p == "":
		return g.Home
	case strings.HasPrefix(p, "./"):
		return g.Home + "/" + strings.TrimPrefix(p, "./")
	case filepath.IsAbs(p):
		return p
	}
	return g.Home + "/" + p
}

func (g Sshd) packed(p string) (gateway.Said, error) {
	held, err := os.Stat(p)
	switch {
	case err == nil && held.Mode().IsRegular():
		return gateway.Said{Exit: 23}, nil
	case err != nil || !held.IsDir():
		return gateway.Said{Exit: 20}, nil
	}
	var archive bytes.Buffer
	w := tar.NewWriter(&archive)
	err = filepath.WalkDir(p, func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		below, _ := filepath.Rel(p, name)
		info, err := entry.Info()
		if err != nil {
			return err
		}
		header, err := tar.FileInfoHeader(info, "")
		if err != nil {
			return err
		}
		if entry.Type()&fs.ModeSymlink != 0 {
			header.Linkname, _ = os.Readlink(name)
		}
		header.Name = "./" + below
		if entry.IsDir() {
			header.Name = strings.TrimSuffix(header.Name, ".") + "/"
		}
		if err := w.WriteHeader(header); err != nil {
			return err
		}
		if info.Mode().IsRegular() {
			data, err := os.ReadFile(name)
			if err != nil {
				return err
			}
			_, err = w.Write(data)
			return err
		}
		return nil
	})
	if err == nil {
		err = w.Close()
	}
	if err != nil {
		return gateway.Said{Errors: err.Error(), Exit: 1}, nil
	}
	file, err := os.CreateTemp("", "guest-archive-")
	if err != nil {
		return gateway.Said{}, err
	}
	defer func() { _ = file.Close() }()
	if _, err := file.Write(archive.Bytes()); err != nil {
		return gateway.Said{}, err
	}
	return gateway.Said{Output: file.Name()}, nil
}

func (g Sshd) read(p, number string) (gateway.Said, error) {
	held, err := os.Stat(p)
	if err != nil || !held.Mode().IsRegular() {
		return gateway.Said{Exit: 20}, nil
	}
	data, err := os.ReadFile(p)
	if err != nil {
		return gateway.Said{}, err
	}
	n, _ := strconv.Atoi(number)
	from, to := min(n*part, len(data)), min((n+1)*part, len(data))
	return gateway.Said{Output: string(data[from:to])}, nil
}

func (g Sshd) written(p, name string, keep, folder bool, input []byte) (gateway.Said, error) {
	if held, err := os.Stat(p); err == nil && held.IsDir() {
		p = strings.TrimSuffix(p, "/") + "/" + name
	}
	said := p
	if below, inside := strings.CutPrefix(p, g.Home+"/"); inside {
		said = below
	}
	held, err := os.Lstat(p)
	there := err == nil
	if keep && there {
		return gateway.Said{Output: said, Exit: 21}, nil
	}
	failed := func(err error) (gateway.Said, error) { return gateway.Said{Errors: err.Error(), Exit: 1}, nil }
	if folder {
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			return failed(err)
		}
	}
	if keep {
		if folder {
			if err := os.Mkdir(p, 0o755); err != nil {
				return gateway.Said{Output: said, Exit: 21}, nil
			}
			if err := unpack(p, input); err != nil {
				return failed(err)
			}
			return gateway.Said{Output: said}, nil
		}
		file, err := os.OpenFile(p, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if err != nil {
			return failed(err)
		}
		_, err = file.Write(input)
		if closed := file.Close(); err == nil {
			err = closed
		}
		if err != nil {
			return failed(err)
		}
		return gateway.Said{Output: said}, nil
	}
	aside, err := os.MkdirTemp(filepath.Dir(p), ".spwn-copy.")
	if err != nil {
		return failed(err)
	}
	defer func() { _ = os.RemoveAll(aside) }()
	landing := filepath.Join(aside, "new")
	if folder {
		err = os.Mkdir(landing, 0o755)
		if err == nil {
			err = unpack(landing, input)
		}
	} else {
		err = os.WriteFile(landing, input, 0o644)
	}
	if err != nil {
		return failed(err)
	}
	if there && (folder || !held.Mode().IsRegular()) {
		if err := os.Rename(p, filepath.Join(aside, "old")); err != nil {
			return failed(err)
		}
	}
	if err := os.Rename(landing, p); err != nil {
		return failed(err)
	}
	return gateway.Said{Output: said}, nil
}

// value: an archive unpacked into a folder, its folders and files alone.
func unpack(into string, input []byte) error {
	entries := tar.NewReader(bytes.NewReader(input))
	for {
		header, err := entries.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		at := filepath.Join(into, header.Name)
		switch header.Typeflag {
		case tar.TypeDir:
			err = os.MkdirAll(at, 0o755)
		case tar.TypeReg:
			var data []byte
			if data, err = io.ReadAll(entries); err == nil {
				err = os.WriteFile(at, data, 0o644)
			}
		default:
			err = errors.New(header.Name + ": this guest unpacks folders and files alone")
		}
		if err != nil {
			return err
		}
	}
}
