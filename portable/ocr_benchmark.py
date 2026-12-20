"""Measure word errors on 60 synthetic bilingual cards. No user documents."""
import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

def distance(a,b):
    row=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        prev,row=row,[i]
        for j,y in enumerate(b,1):
            row.append(min(row[-1]+1,prev[j]+1,prev[j-1]+(x!=y)))
    return row[-1]

def benchmark(degraded=False):
    from preprocess import prepare
    from PIL import ImageFilter
    labels=[('पापा का दस्तावेज','Papa PAN sample'),('गाड़ी का बीमा','Car insurance'),
            ('गोवा यात्रा','Goa trip'),('स्कूल की रसीद','School receipt'),
            ('घर का बिल','Home bill'),('परिवार की फोटो','Family photo')]
    errors=[0,0]
    counts=[0,0]
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'sample.png'
        for i in range(60):
            hi,en=labels[i%6]
            lines=[hi+' नमूना',en+' '+str(2016+i//6)]
            image=Image.new('RGB',(1000,260),'white')
            draw=ImageDraw.Draw(image)
            for j,text in enumerate(lines):
                font=ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoSans'+('Devanagari' if j==0 else '')+'-Regular.ttf',42+i%5)
                draw.text((40,12+j*108),text,font=font,fill='#161616')
            if degraded:
                image=image.resize((800,208)).filter(ImageFilter.GaussianBlur(0.6)).rotate(i%5-2,fillcolor='white',expand=True)
                image=image.point(lambda x: 60+x*0.6)
            prepare(image).save(file)
            result=subprocess.check_output(['tesseract',str(file),'stdout','-l','eng+hin','--psm','6'],env=dict(os.environ,OMP_THREAD_LIMIT='1')).decode().strip().splitlines()
            for j,line in enumerate(lines):
                expected=line.casefold().split()
                actual=(' '.join(result[1:]) if j else (result or [''])[0]).casefold().split()
                errors[j]+=distance(expected,actual)
                counts[j]+=len(expected)
    for label,n,e in zip(('Hindi','English'),counts,errors):
        print(label,n,e,round(e*100/n,2),'% word error rate')

if __name__=='__main__':
    benchmark()
    benchmark(True)
