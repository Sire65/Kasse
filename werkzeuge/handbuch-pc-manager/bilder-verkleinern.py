#!/usr/bin/env python3
"""Verkleinert die Bildschirmfotos: 256 Farben statt Millionen, gleiche Pixelzahl.

Aufruf: python3 bilder-verkleinern.py <Ordner>
Braucht Pillow (auf dem Bau-Rechner vorhanden). Ohne Pillow bleiben die Bilder, wie sie sind.
"""
import glob
import os
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit(1)

ordner = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "bilder")
vorher = nachher = 0
for datei in sorted(glob.glob(os.path.join(ordner, "*.png"))):
    vorher += os.path.getsize(datei)
    bild = Image.open(datei)
    if bild.mode != "P":
        bild = bild.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        bild.save(datei, optimize=True)
    nachher += os.path.getsize(datei)
print(f"Bilder verkleinert: {vorher // 1024} KB -> {nachher // 1024} KB")
