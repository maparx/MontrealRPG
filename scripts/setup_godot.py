#!/usr/bin/env python3
"""Install the pinned Godot version for 64-bit Linux.

Usage: python3 scripts/setup_godot.py [--templates]

The editor goes to ~/.local/share/montrealrpg/, beside any other Godot you use.
--templates also installs the files needed to build the game. Only the four
files we need are fetched from the 1.3 GB archive. Every file is checked against
a known SHA-256, and running the script again does nothing when all is in place.
"""

import argparse
import hashlib
import io
import os
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

VERSION = "4.8-stable"
RELEASE = f"https://github.com/godotengine/godot-builds/releases/download/{VERSION}"
EDITOR_ARCHIVE = f"{RELEASE}/Godot_v{VERSION}_linux.x86_64.zip"
TEMPLATE_ARCHIVE = f"{RELEASE}/Godot_v{VERSION}_export_templates.tpz"
EDITOR_FILE = f"Godot_v{VERSION}_linux.x86_64"

DATA_HOME = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
EDITOR_DIR = DATA_HOME / "montrealrpg"
TEMPLATE_DIR = DATA_HOME / "godot/export_templates" / VERSION.replace("-", ".")

EDITOR_SHA256 = {EDITOR_FILE: "282e94c68452b889e85f8ce42bc08ddc3bab8fce0633c567ddd4856c02e1942a"}
TEMPLATE_SHA256 = {
    "version.txt": "e176cfdca00931c30c1f60a3958fd0003733c662b59e8d60e551c20c71373d4f",
    "linux_release.x86_64": "b82e14a8372e07ac58abf333459175bbe2c156e2c66258390dcc7adb4900a535",
    "windows_release_x86_64.exe": "582330ed96d4981bc408e6db5cf2c46033c5e46c43254f229a6ab1ee1711f9eb",
    "web_nothreads_release.zip": "db4f4b1b66353f7e33e0f190dc2e608e50970a1995e8ad9628e8d2852e57105a",
}


class RemoteFile(io.RawIOBase):
    """A read-only file on a web server, fetched in ranges as it is read."""

    def __init__(self, url):
        self.url = url
        self.position = 0
        with self._open("bytes=0-0") as response:
            self.size = int(response.headers["Content-Range"].rsplit("/", 1)[1])

    def _open(self, byte_range):
        request = urllib.request.Request(self.url, headers={"Range": byte_range})
        response = urllib.request.urlopen(request, timeout=60)
        if response.status != 206:
            raise OSError(f"the server ignored the byte range for {self.url}")
        return response

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=os.SEEK_SET):
        start = {os.SEEK_SET: 0, os.SEEK_CUR: self.position, os.SEEK_END: self.size}[whence]
        self.position = start + offset
        return self.position

    def readinto(self, buffer):
        if self.position >= self.size or not buffer:
            return 0
        end = min(self.position + len(buffer), self.size) - 1
        with self._open(f"bytes={self.position}-{end}") as response:
            data = response.read()
        buffer[: len(data)] = data
        self.position += len(data)
        return len(data)


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as file:
        while chunk := file.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def install(archive_url, folder, expected, prefix=""):
    """Extract the expected files that are missing or damaged. Returns their names."""
    wanted = [
        name for name, digest in expected.items()
        if not (folder / name).is_file() or sha256(folder / name) != digest
    ]
    if not wanted:
        return []
    folder.mkdir(parents=True, exist_ok=True)
    remote = io.BufferedReader(RemoteFile(archive_url), buffer_size=8 << 20)
    with zipfile.ZipFile(remote) as archive:
        for name in wanted:
            print(f"Downloading {name}", flush=True)
            # Write beside the target, so an interrupted run never leaves a partial file.
            with tempfile.NamedTemporaryFile(dir=folder, delete=False) as partial:
                path = Path(partial.name)
                try:
                    with archive.open(prefix + name) as source:
                        while chunk := source.read(1 << 20):
                            partial.write(chunk)
                    partial.close()
                    if sha256(path) != expected[name]:
                        raise OSError(f"{name} does not match its expected checksum")
                    path.chmod(0o755)
                    path.replace(folder / name)
                finally:
                    path.unlink(missing_ok=True)
    return wanted


def main():
    parser = argparse.ArgumentParser(description="Install the pinned Godot version.")
    parser.add_argument("--templates", action="store_true", help="also install the build templates")
    arguments = parser.parse_args()
    if sys.platform != "linux" or os.uname().machine != "x86_64":
        sys.exit("This script supports 64-bit Linux on Intel or AMD processors only.")

    install(EDITOR_ARCHIVE, EDITOR_DIR, EDITOR_SHA256)
    if arguments.templates:
        install(TEMPLATE_ARCHIVE, TEMPLATE_DIR, TEMPLATE_SHA256, "templates/")
    print(f"Godot {VERSION} is ready. Open the project with: scripts/godot.sh --editor")


if __name__ == "__main__":
    main()
