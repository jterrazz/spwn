#!/bin/sh
set -eu

COPYFILE_DISABLE=1 tar -czf "$2/${3}_darwin_arm64.tar.gz" -C "$1" Contents
