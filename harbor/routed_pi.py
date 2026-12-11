"""Harbor agent: Harbor 0.28.0's built-in Pi adapter + the routed-harness extension.

Why this exists (verified in harbor/agents/installed/pi.py, 0.28.0): the stock adapter only passes
`--extension` for its own MCP adapter and max_turns helper. It has no option to load a project
extension and never reads ~/.pi/agent/settings.json for us. This subclass appends one
`--extension <path>` flag through the adapter's supported `build_cli_flags()` hook; nothing else
in the adapter is overridden.

Usage (job config / CLI): --agent-import-path routed_pi:RoutedPi  (with this directory on PYTHONPATH)
The extension files must exist in the task container at EXTENSION_PATH: mount them read-only
(see harbor/job.example.json). ROUTER_* variables are passed with --ae KEY=VALUE.
"""
from __future__ import annotations

import os
import shlex

from harbor.agents.installed.pi import Pi

DEFAULT_EXTENSION_PATH = "/opt/routed-harness/src/index.js"


class RoutedPi(Pi):
    @property
    def extension_path(self) -> str:
        # Container path, never a host (Windows) path.
        return os.environ.get("ROUTED_HARNESS_EXTENSION", DEFAULT_EXTENSION_PATH)

    def build_cli_flags(self) -> str:
        flags = super().build_cli_flags()
        ext = f"--extension {shlex.quote(self.extension_path)}"
        return f"{ext} {flags}".strip()
