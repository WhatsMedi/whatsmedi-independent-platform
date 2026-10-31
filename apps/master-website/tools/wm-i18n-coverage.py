"""Route-wide bilingual catalog audit for the static WhatsMedi public site.

This tool is intentionally offline: it never translates text and never makes
network calls.  It extracts the English source inventory that reviewers must
approve for Hindi publication and makes an incomplete Hindi release fail.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

SKIP_TAGS = {"script", "style", "template", "noscript", "code", "pre"}
ATTRIBUTES = {"placeholder", "aria-label", "title", "value"}
LEGAL = ("privacy", "terms", "compliance", "refund", "shipping", "cookie", "grievance", "accessibility", "account-deletion")
SAFETY = ("safety", "emergency", "incident")
CONSENT = ("consent",)
CLINICAL = ("health", "ask", "report", "family", "saathi")
COMMERCE = ("pharmacy", "partner", "order", "refill", "medicine", "payment", "delivery", "prescription")


def domain_for(route: str) -> str:
    value = route.lower()
    for domain, markers in (("legal", LEGAL), ("safety", SAFETY), ("consent", CONSENT), ("clinical", CLINICAL), ("regulatedCommerce", COMMERCE)):
        if any(marker in value for marker in markers):
            return domain
    return "general"


class InventoryParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.values: list[tuple[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.stack.append(tag)
        if tag in SKIP_TAGS:
            return
        for name, value in attrs:
            if name.lower() in ATTRIBUTES and value and value.strip():
                self.values.append((f"@{name.lower()}", html.unescape(value).strip()))

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index] == tag:
                del self.stack[index:]
                break

    def handle_data(self, data: str) -> None:
        if self.stack and self.stack[-1] in SKIP_TAGS:
            return
        value = " ".join(data.split())
        if value:
            self.values.append(("text", value))


def html_files(root: Path) -> list[Path]:
    ignored = {"backups", "archive", "node_modules", ".git"}
    return sorted(path for path in root.rglob("*.html") if not any(part in ignored or part.startswith(".phase") for part in path.relative_to(root).parts))


def route_for(root: Path, path: Path) -> str:
    relative = path.relative_to(root).as_posix()
    if relative == "index.html":
        return "/"
    if relative.endswith("/index.html"):
        return "/" + relative[:-11] + "/"
    return "/" + relative[:-5]


def dictionary_keys(path: Path) -> set[str]:
    source = path.read_text(encoding="utf-8")
    # The existing draft uses quoted JavaScript object keys. Decode only the
    # supported literal escapes; this is an audit, not a JavaScript evaluator.
    keys = set()
    for match in re.finditer(r"^\s*'((?:\\.|[^'])*)'\s*:", source, re.MULTILINE):
        try:
            keys.add(bytes(match.group(1), "utf-8").decode("unicode_escape"))
        except UnicodeDecodeError:
            keys.add(match.group(1))
    return keys


def build_inventory(root: Path, draft_keys: set[str]) -> dict:
    entries: list[dict] = []
    routes = []
    for path in html_files(root):
        route = route_for(root, path)
        parser = InventoryParser()
        parser.feed(path.read_text(encoding="utf-8", errors="replace"))
        routes.append(route)
        for kind, text in parser.values:
            if text in {"∞", "☰", "◐"} or re.fullmatch(r"[\d\s.,:+%/-]+", text):
                continue
            entries.append({"route": route, "kind": kind, "source": text, "domain": domain_for(route), "draftHindi": text in draft_keys})
    unique = {entry["source"] for entry in entries}
    covered = {entry["source"] for entry in entries if entry["draftHindi"]}
    domains = Counter(entry["domain"] for entry in entries)
    return {
        "schemaVersion": 1,
        "routes": routes,
        "entryCount": len(entries),
        "uniqueSourceCount": len(unique),
        "draftHindiCoveredUniqueCount": len(covered),
        "draftHindiMissingUniqueCount": len(unique - covered),
        "domainCounts": dict(sorted(domains.items())),
        "entries": entries,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--require-hi", action="store_true", help="Fail unless Hindi is explicitly released and has complete coverage.")
    args = parser.parse_args()
    root = args.root.resolve()
    draft_keys = dictionary_keys(root / "i18n-dictionary.js")
    inventory = build_inventory(root, draft_keys)
    preview = (root.parent / "tools" / "whatsmedi-route-aware-preview.py").read_text(encoding="utf-8")
    controller = (root / "wm-i18n.js").read_text(encoding="utf-8")
    catalog = (root / "wm-i18n-catalog.js").read_text(encoding="utf-8")
    inventory["controllerChecks"] = {
        "sharedInjection": all(asset in preview for asset in ("i18n-dictionary.js", "wm-i18n-catalog.js", "wm-i18n.js")),
        "routeAndInputPreservingController": all(token in controller for token in ("STORAGE_KEY", "MutationObserver", "setLocale", "getMissing")),
        "hindiReleaseFailClosed": "hi: false" in catalog and "locale-not-published" in controller,
    }
    inventory["hindiReleaseReady"] = inventory["draftHindiMissingUniqueCount"] == 0 and "hi: true" in catalog
    if args.manifest:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in inventory.items() if key != "entries"}, ensure_ascii=False, indent=2))
    if args.require_hi and not inventory["hindiReleaseReady"]:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
