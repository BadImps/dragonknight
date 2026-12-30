"""Bake sky visibility and warm wall bounce from the Capital collision footprints.
Run with Python + numpy + Pillow. Coordinates match capGround, PNG top is -Z.
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageFilter

base = Path(__file__).resolve().parents[1] / "3d"
layout = json.loads((base/"sim/capital-layout.js").read_text().split("const layout=")[1].split(";")[0])
w,h = layout["nx"]*2, layout["nz"]*2
step = layout["step"]/2
roof = np.zeros((h,w), dtype=np.float32)
for obj in layout["solids"]:
    x,z = (obj["x"]-layout["x0"])/step, (obj["z"]-layout["z0"])/step
    a,b = obj.get("hx",obj.get("r")), obj.get("hz",obj.get("r"))
    # Approximate eaves on a local horizontal plane. Ignore narrow railings.
    if min(a,b)<.8:
        continue
    patch = roof[max(0,round(z-b/step)):round(z+b/step),max(0,round(x-a/step)):round(x+a/step)]
    np.maximum(patch,min(15,2+min(a,b)*1.55),out=patch)
pad = np.pad(roof,12)
sky = np.zeros_like(roof)
bounce = np.zeros_like(roof)
for theta in np.arange(24)*np.pi/12:
    horizon = np.zeros_like(roof)
    for distance in range(1,13):
        x,z = 12+round(distance*np.sin(theta)),12+round(distance*np.cos(theta))
        slope = pad[z:z+h,x:x+w]/(step*distance)
        np.maximum(horizon,slope,out=horizon)
    covered = horizon**2/(1+horizon**2)
    sky += (1-covered)/24
    bounce += covered*max(0,np.cos(theta-.7))/24
light = .59+.41*sky[:,:,None]+bounce[:,:,None]*np.array([.32,.205,.106])
image = Image.fromarray(np.uint8(np.clip(light*255,0,255)))
image.filter(ImageFilter.GaussianBlur(.72)).save(base/"ui/capital-light.png",optimize=True)
