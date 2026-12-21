"""Optional local OCR preprocessing. Preserve the source image."""
from PIL import Image,ImageFilter,ImageOps


def prepare(source):
    image=ImageOps.exif_transpose(source).convert('L')
    image.thumbnail((2600,2600))
    image=ImageOps.autocontrast(image.filter(ImageFilter.MedianFilter(3)))
    sample=image.copy()
    sample.thumbnail((900,900))
    ink=sample.point(lambda x: 255 if x<140 else 0)
    def score(angle):
        projection=ink.rotate(angle,expand=True).resize((1,ink.height),Image.Resampling.BOX)
        rows=list(projection.tobytes())
        return sum((a-b)**2 for a,b in zip(rows,rows[1:]))
    angle=max([0,-1,1,-2,2,-3,3,-4,4],key=score)
    image=image.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True,fillcolor=255) if angle else image
    # Preserve aspect ratio and the existing 2600-pixel per-side cap.
    if max(image.size)<=1300:
        image=image.resize((image.width*2,image.height*2),Image.Resampling.LANCZOS)
    return image
