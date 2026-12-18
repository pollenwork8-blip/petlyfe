"""Shrink the extra place and groomer photos in place.

Same file names, same paths, same formats. Each photo is scaled down to at most
1280 px wide and re-saved with a lower quality. A file is only replaced when the
new one is smaller.
"""
import os
import sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
DIRS = [os.path.join(ROOT, 'home', 'places'), os.path.join(ROOT, 'market', 'groomers')]
MAX_W = 1280
JPEG_Q = 80
WEBP_Q = 80
# A second pass for files that are still heavy after the first one.
HARD_W = 1200
HARD_Q = 74
HARD_KB = 150


def targets():
    for base in DIRS:
        for name in sorted(os.listdir(base)):
            folder = os.path.join(base, name)
            if not os.path.isdir(folder):
                continue
            for f in sorted(os.listdir(folder)):
                if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
                    yield os.path.join(folder, f)


def shrink(path):
    before = os.path.getsize(path)
    ext = os.path.splitext(path)[1].lower()
    im = Image.open(path)
    im.load()
    w, h = im.size
    if w > MAX_W:
        im = im.resize((MAX_W, round(h * MAX_W / w)), Image.LANCZOS)

    tmp = path + '.new'
    if ext in ('.jpg', '.jpeg'):
        im = im.convert('RGB')
        im.save(tmp, 'JPEG', quality=JPEG_Q, optimize=True, progressive=True)
    elif ext == '.png':
        # A photo as a full-colour PNG is huge; a 256-colour palette keeps it
        # readable at slider size and cuts the file by a large factor.
        if im.mode != 'RGBA':
            im = im.convert('RGB')
        if im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 255:
            q = im.quantize(colors=256, method=Image.FASTOCTREE, dither=Image.FLOYDSTEINBERG)
        else:
            q = im.convert('RGB').quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
        q.save(tmp, 'PNG', optimize=True)
    elif ext == '.webp':
        im.save(tmp, 'WEBP', quality=WEBP_Q, method=6)

    after = os.path.getsize(tmp)
    if after >= before:
        os.remove(tmp)
        return before, before, False
    os.replace(tmp, path)
    return before, after, True


def hard_pass(path):
    """Shrink a file that is still large: narrower and a lower quality."""
    before = os.path.getsize(path)
    if before < HARD_KB * 1024:
        return before, before, False
    ext = os.path.splitext(path)[1].lower()
    im = Image.open(path)
    im.load()
    w, h = im.size
    if w > HARD_W:
        im = im.resize((HARD_W, round(h * HARD_W / w)), Image.LANCZOS)
    tmp = path + '.new'
    if ext in ('.jpg', '.jpeg'):
        im.convert('RGB').save(tmp, 'JPEG', quality=HARD_Q, optimize=True, progressive=True)
    elif ext == '.webp':
        im.save(tmp, 'WEBP', quality=HARD_Q, method=6)
    else:
        return before, before, False
    after = os.path.getsize(tmp)
    if after >= before:
        os.remove(tmp)
        return before, before, False
    os.replace(tmp, path)
    return before, after, True


def main():
    hard = '--hard' in sys.argv
    total_before = total_after = 0
    for path in targets():
        try:
            b, a, changed = hard_pass(path) if hard else shrink(path)
        except Exception as e:  # keep the original file on any error
            print('SKIP', path, e)
            continue
        total_before += b
        total_after += a
        rel = os.path.relpath(path, ROOT)
        print(f'{b/1024:8.1f} KB -> {a/1024:8.1f} KB  {"ok" if changed else "kept"}  {rel}')
    print(f'\nTOTAL {total_before/1048576:.2f} MB -> {total_after/1048576:.2f} MB')
    print('folder now:', sum(os.path.getsize(p) for p in targets()) / 1048576, 'MB')


if __name__ == '__main__':
    sys.exit(main())
