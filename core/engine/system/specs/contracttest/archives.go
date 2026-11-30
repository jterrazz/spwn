package contracttest

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"io/fs"
	"strings"
)

// value: one entry a suite writes into an archive: a folder when its name ends in a slash, a link when it names
// one, a second name of a file before it when it names one in Hard, which a tar alone can say, else a file of its
// body; Setuid asks the setuid and setgid bits beside the bits it runs with.
type Entry struct {
	Name, Body, Link, Hard string
	Runs, Setuid           bool
}

func Zip(entries ...Entry) []byte {
	var written bytes.Buffer
	archive := zip.NewWriter(&written)
	for _, entry := range entries {
		header := &zip.FileHeader{Name: entry.Name, Method: zip.Deflate}
		switch {
		case strings.HasSuffix(entry.Name, "/"):
			header.SetMode(fs.ModeDir | 0o755)
		case entry.Link != "":
			header.SetMode(fs.ModeSymlink | 0o777)
		case entry.Runs:
			header.SetMode(0o755)
		default:
			header.SetMode(0o644)
		}
		if entry.Setuid {
			header.SetMode(header.Mode() | fs.ModeSetuid | fs.ModeSetgid)
		}
		file, err := archive.CreateHeader(header)
		if err != nil {
			panic(err)
		}
		body := entry.Body
		if entry.Link != "" {
			body = entry.Link
		}
		if _, err := file.Write([]byte(body)); err != nil {
			panic(err)
		}
	}
	if err := archive.Close(); err != nil {
		panic(err)
	}
	return written.Bytes()
}

func TarGz(entries ...Entry) []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	archive := tar.NewWriter(zipped)
	for _, entry := range entries {
		header := &tar.Header{Name: entry.Name, Mode: 0o644, Typeflag: tar.TypeReg, Size: int64(len(entry.Body)), Format: tar.FormatPAX}
		switch {
		case strings.HasSuffix(entry.Name, "/"):
			header.Typeflag, header.Mode, header.Size = tar.TypeDir, 0o755, 0
		case entry.Link != "":
			header.Typeflag, header.Linkname, header.Size = tar.TypeSymlink, entry.Link, 0
		case entry.Hard != "":
			header.Typeflag, header.Linkname, header.Size = tar.TypeLink, entry.Hard, 0
		case entry.Runs:
			header.Mode = 0o755
		}
		if entry.Setuid {
			header.Mode |= 0o6000
		}
		if err := archive.WriteHeader(header); err != nil {
			panic(err)
		}
		if header.Size > 0 {
			if _, err := archive.Write([]byte(entry.Body)); err != nil {
				panic(err)
			}
		}
	}
	if err := archive.Close(); err != nil {
		panic(err)
	}
	if err := zipped.Close(); err != nil {
		panic(err)
	}
	return written.Bytes()
}
