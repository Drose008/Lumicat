"""Check the extension and build one package per browser family.

  dist/lumicat-chrome.zip     Chrome, Edge, Brave, Opera, Vivaldi, Arc
  dist/lumicat-firefox.zip    Firefox 128+ (desktop and Android)

extension/manifest.json stays the Chrome manifest (so "Load unpacked" on extension/ still works).
The Firefox manifest is derived from it here: Firefox has no service workers, so the background
becomes an event page, and it needs an add-on id.
"""
import copy
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
DIST = ROOT / "dist"

GECKO_ID = "lumicat@example.com"  # CHANGE ME before publishing: an email-style id you control, or a {uuid}


def load_manifest():
    return json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))


def firefox_manifest(chrome):
    m = copy.deepcopy(chrome)
    m["background"] = {"scripts": [chrome["background"]["service_worker"]]}
    m["browser_specific_settings"] = {
        "gecko": {
            "id": GECKO_ID,
            "strict_min_version": "128.0",                          # first Firefox with world:"MAIN" content scripts
            "data_collection_permissions": {"required": ["none"]},  # Lumicat collects and sends no data
        }
    }
    return m


def check(manifest):
    needed = {manifest["background"]["service_worker"]}
    for cs in manifest.get("content_scripts", []):
        needed.update(cs["js"])
    for war in manifest.get("web_accessible_resources", []):
        needed.update(war["resources"])
    needed.update(manifest.get("icons", {}).values())
    missing = [n for n in sorted(needed) if not (EXT / n).exists() and not list(EXT.glob(n))]  # globs like fonts/* allowed
    if missing:
        raise SystemExit(f"Missing files referenced by manifest: {missing}")
    print("manifest OK:", manifest["name"], manifest["version"])


def zip_ext(manifest, out):
    """Zip extension/ with the given manifest written in place of manifest.json."""
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(EXT.rglob("*")):
            if p.is_file() and p.name != "manifest.json":
                z.write(p, p.relative_to(EXT))
        z.writestr("manifest.json", json.dumps(manifest, indent=2))
    print("created", out.relative_to(ROOT))


def build():
    chrome = load_manifest()
    check(chrome)
    DIST.mkdir(exist_ok=True)
    zip_ext(chrome, DIST / "lumicat-chrome.zip")
    zip_ext(firefox_manifest(chrome), DIST / "lumicat-firefox.zip")


if __name__ == "__main__":
    build()
