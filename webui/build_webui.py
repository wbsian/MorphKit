#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# Device Faker: https://github.com/Seyud/device_faker

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path


def _configure_utf8() -> None:
    for name in ("stdout", "stderr"):
        stream = getattr(sys, name, None)
        if stream is not None and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")


class WebUIBuilder:
    def __init__(self, project_dir: str | None = None) -> None:
        self.project_dir = Path(project_dir) if project_dir else Path(__file__).parent
        self.dist_dir = (
            self.project_dir.parent / "module" / "webroot"
            if (self.project_dir / "vite.config.ts").exists()
            else self.project_dir / "dist"
        )
        self.node_modules = self.project_dir / "node_modules"
        if not (self.project_dir / "package.json").exists():
            raise FileNotFoundError(f"package.json not found in {self.project_dir}")

        npm_name = "npm.cmd" if os.name == "nt" else "npm"
        self.npm = shutil.which(npm_name) or (
            shutil.which(npm_name, path=r"D:\nodejs") if os.name == "nt" else None
        )
        if not self.npm:
            raise RuntimeError("npm not found in PATH")

    def run_npm(self, *args: str) -> bool:
        proc = subprocess.run([self.npm, *args], cwd=self.project_dir)
        return proc.returncode == 0

    def build(self, skip_deps_check: bool = False) -> bool:
        if not skip_deps_check:
            if not self.run_npm("ci", "--no-audit", "--no-fund"):
                return False
        if not self.run_npm("run", "type-check"):
            return False
        if not self.run_npm("run", "lint"):
            if not (self.run_npm("run", "lint:fix") and self.run_npm("run", "lint")):
                return False
        return self.run_npm("run", "build")

    def clean(self, include_deps: bool = False) -> None:
        for target in (self.dist_dir,) + (
            (self.node_modules, self.project_dir / ".vite", self.project_dir / ".cache")
            if include_deps
            else ()
        ):
            if target.exists():
                shutil.rmtree(target)


def main() -> None:
    _configure_utf8()
    parser = argparse.ArgumentParser(description="MorphKit WebUI builder")
    parser.add_argument(
        "command",
        nargs="?",
        default="build",
        choices=["dev", "build", "lint", "lint:fix", "format", "format:check", "type-check", "clean", "clean:all"],
    )
    parser.add_argument("--project-dir", type=str)
    parser.add_argument("--skip-deps-check", action="store_true")
    args = parser.parse_args()

    builder = WebUIBuilder(args.project_dir)
    cmd = args.command
    if cmd == "build":
        sys.exit(0 if builder.build(skip_deps_check=args.skip_deps_check) else 1)
    elif cmd == "dev":
        if not builder.node_modules.exists() and not builder.run_npm("install"):
            sys.exit(1)
        builder.run_npm("run", "dev")
    elif cmd == "clean":
        builder.clean(include_deps=False)
    elif cmd == "clean:all":
        builder.clean(include_deps=True)
    else:
        sys.exit(0 if builder.run_npm("run", cmd) else 1)


if __name__ == "__main__":
    main()
