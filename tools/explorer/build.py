"""Bundle the explorer with local Three.js and CC0 assets; standard library only."""
import base64
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
GAME = ROOT / "3d"
WORLD = GAME / "models/world"


def read(path):
    return path.read_text(encoding="utf-8")


def inline(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def replace(source, target, substitution):
    if target not in source:
        raise ValueError(f"Explorer bundle hook missing: {target}")
    return source.replace(target, substitution)


def build():
    scripts = [read(GAME / "lib" / (name + ".js")) for name in
               ("three.min", "BufferGeometryUtils", "GLTFLoader", "SkeletonUtils")]
    scripts.extend(read(GAME / (name + ".js")) for name in ("grain", "regalia", "toon", "vale"))
    game = read(GAME / "game.js")
    start = game.index("const mulberry32 =")
    scripts.append(game[start:game.index("\n};", start) + 3])
    models = {p.relative_to(WORLD).as_posix(): inline(p) for p in sorted(WORLD.rglob("*.glb"))}
    scripts.append("const models=" + json.dumps(models) + ";\n")
    loader = replace(read(GAME / "map-assets.js"), "loader.load(BASE + path + '?v=1',",
                     "loader.parse(Uint8Array.from(atob(models[path]),c=>c.charCodeAt(0)).buffer,'',")
    loader = replace(loader, "}, undefined, error =>", "}, error =>")
    scripts.append(replace(loader, "const hull = geo.clone();",
                           "const hull = geo.clone(); hull.userData.width=thickness;"))
    scripts.extend(read(GAME / (name + ".js")) for name in
                   ("world-art", "climate", "render-budget", "districts", "villagers"))
    cover = "addGroundCover(root, dressing, styleRng, m);"
    scripts.append(replace(read(GAME / "maps.js"), cover, cover + """
    scatterProps(root,dressing,styleRng,'rock1',85,14,70,0.26,{});
    scatterProps(root,dressing,styleRng,'rock2',56,14,70,0.38,{});"""))
    viewer = replace(read(HERE / "viewer.js"), "PREVIEW_DATA", inline(HERE / "preview.jpg"))
    bundle = "\n;\n".join(scripts).replace("</script", "<\\/script")
    page = replace(read(HERE / "shell.html"), "/*bundle*/", bundle)
    output = ROOT / "world/index.html"
    output.parent.mkdir(exist_ok=True)
    output.write_bytes(replace(page, "/*viewer*/", viewer).encode("utf-8"))
    print(output, output.stat().st_size)


if __name__ == "__main__":
    build()
