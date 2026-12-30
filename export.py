"""Pack the game with all assets into one HTML document. Uses only Python's stdlib."""
import argparse
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MIME = {".webp": "image/webp", ".woff2": "font/woff2", ".mp3": "audio/mpeg"}


def data_uri(asset):
    content = base64.b64encode(asset.read_bytes()).decode("ascii")
    return f"data:{MIME[asset.suffix]};base64,{content}"


def pack():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    styles = re.findall(r'<link rel="stylesheet" href="([^"]+)">', html)
    css = "\n".join((ROOT / path).read_text(encoding="utf-8") for path in styles)
    for path in styles[1:]:
        html = html.replace(f'<link rel="stylesheet" href="{path}">', "")
    levels = {}
    for path in sorted((ROOT / "assets").iterdir()):
        if path.suffix not in MIME:
            continue
        uri = data_uri(path)
        key = "assets/" + path.name
        if key in css:
            css = css.replace(key, uri)
        elif key in html:
            html = html.replace(key, uri)
        elif path.suffix == ".webp":
            if path.stem not in {'stone','brick','relics','props','solace','ruin','spiral','crypt','archive'}:
                continue
            levels[path.stem] = uri
        else:
            raise ValueError(f"Unmatched asset: {key}")
    css_tag = '<link rel="stylesheet" href="style.css">'
    html = html.replace(css_tag, "<style>\n" + css + "\n</style>")

    def inline_script(tag):
        code = (ROOT / tag[1]).read_text(encoding="utf-8")
        if tag[1] == "render.js":
            code = "const paintedLevels=" + json.dumps(levels) + ";\n" + code.replace(
                "'assets/'+name+'.webp'", "paintedLevels[name]"
            )
        return "<script>\n" + code + "\n</script>"

    html = re.sub(r'<script src="([^"]+)"></script>', inline_script, html)
    if "assets/" in html:
        raise ValueError("Check external asset references")
    notices = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "assets").glob("*LICENSE.txt")))
    return html.replace("</body>", '<script type="text/plain" id="font-licenses">\n' + notices + '\n</script>\n</body>')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", default=ROOT.parent / "BlackSun.html")
    args = parser.parse_args()
    args.output.write_text(pack(), encoding="utf-8")
    print(f"{args.output} ({args.output.stat().st_size:,} bytes)")
