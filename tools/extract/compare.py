#!/usr/bin/env python3
"""compare.py RECORDS PAGES [--limit N]: the pages as a browser draws them (shoot.mjs) against the
game's own screenshots of the same screens (extract.py). Per screen: the mean difference of a
channel, 0 to 255, and the part of 16 x 16 tiles whose mean differs by over 12, which a letter's
edges do not reach and a thing missing or misplaced does. Fails over --limit percent of tiles."""
import argparse, glob, os, sys
from PIL import Image, ImageChops, ImageStat


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('records'), ap.add_argument('pages')
    ap.add_argument('--limit', type=float, default=1.5)
    a = ap.parse_args()
    rows = []
    for p in sorted(glob.glob(os.path.join(a.pages, '*', '*.png'))):
        n = os.path.relpath(p, a.pages)
        x, y = Image.open(p).convert('RGB'), Image.open(os.path.join(a.records, 'shots', n)).convert('RGB')
        small = (x.width // 16, x.height // 16)
        d = ImageChops.difference(x.resize(small, Image.BOX), y.resize(small, Image.BOX))
        w, h = d.size
        t = [max(d.getpixel((i % w, i // w))) for i in range(w * h)]
        rows.append((100 * sum(v > 12 for v in t) / len(t), sum(ImageStat.Stat(ImageChops.difference(x, y)).mean) / 3, n))
    rows.sort(reverse=True)
    for tiles, mean, n in rows[:25]:
        print(f'{tiles:6.2f}% {mean:6.2f}  {n}')
    over = [r for r in rows if r[0] > a.limit]
    print(f'compare: {len(rows)} pages, mean difference {sum(r[1] for r in rows) / len(rows):.2f} of 255, {len(over)} over {a.limit}% of tiles')
    return 1 if over else 0


if __name__ == '__main__':
    sys.exit(main())
