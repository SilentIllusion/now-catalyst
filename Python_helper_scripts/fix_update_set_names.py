"""
Rename ServiceNow update set XML files based on the update set name inside them.

Scans your Downloads folder for .xml files, looks for the update set name
(<sys_remote_update_set><name> in exported update sets), and renames the
file to match. Handles duplicate names and invalid filename characters.
"""

import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

# Adjust if your downloads folder lives somewhere else
DOWNLOADS = Path.home() / "Downloads" 

# Set to True to preview renames without actually changing anything
DRY_RUN = False

# Characters not allowed in Windows/macOS filenames
INVALID_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def get_update_set_name(xml_path: Path) -> str | None:
    """Parse the XML and return the update set name, or None if not found."""
    try:
        # iterparse avoids loading huge update sets fully into memory
        for _, elem in ET.iterparse(xml_path, events=("end",)):
            tag = elem.tag.lower()
            if tag in ("sys_remote_update_set", "sys_update_set"):
                name_elem = elem.find("name")
                if name_elem is not None and name_elem.text:
                    return name_elem.text.strip()
            # Free memory as we go
            elem.clear()
    except ET.ParseError as e:
        print(f"  [skip] {xml_path.name}: not valid XML ({e})")
    except OSError as e:
        print(f"  [skip] {xml_path.name}: could not read file ({e})")
    return None


def sanitize_filename(name: str) -> str:
    """Strip characters that aren't allowed in filenames."""
    cleaned = INVALID_CHARS.sub("_", name).strip(". ")
    return cleaned or "unnamed_update_set"


def unique_path(directory: Path, base_name: str) -> Path:
    """Return a path that doesn't collide with an existing file."""
    candidate = directory / f"{base_name}.xml"
    counter = 2
    while candidate.exists():
        candidate = directory / f"{base_name} ({counter}).xml"
        counter += 1
    return candidate


def main() -> None:
    if not DOWNLOADS.is_dir():
        sys.exit(f"Downloads folder not found at: {DOWNLOADS}")

    xml_files = sorted(DOWNLOADS.glob("*.xml"))
    if not xml_files:
        print(f"No .xml files found in {DOWNLOADS}")
        return

    renamed = skipped = 0
    print(f"Scanning {len(xml_files)} XML file(s) in {DOWNLOADS}\n")

    for xml_file in xml_files:
        name = get_update_set_name(xml_file)
        if not name:
            print(f"  [skip] {xml_file.name}: no update set name found")
            skipped += 1
            continue

        new_base = sanitize_filename(name)

        # Already named correctly (exact match or numbered duplicate)
        if xml_file.stem == new_base or re.fullmatch(
            re.escape(new_base) + r" \(\d+\)", xml_file.stem
        ):
            print(f"  [ok]   {xml_file.name}: already named correctly")
            skipped += 1
            continue

        target = unique_path(DOWNLOADS, new_base)

        if DRY_RUN:
            print(f"  [dry]  {xml_file.name}  ->  {target.name}")
        else:
            xml_file.rename(target)
            print(f"  [done] {xml_file.name}  ->  {target.name}")
        renamed += 1

    print(f"\nFinished: {renamed} renamed, {skipped} skipped.")


if __name__ == "__main__":
    main()