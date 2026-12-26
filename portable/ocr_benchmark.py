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

LABELS=[('पापा का दस्तावेज','Papa PAN sample'),('गाड़ी का बीमा','Car insurance'),
            ('गोवा यात्रा','Goa trip'),('स्कूल की रसीद','School receipt'),
            ('घर का बिल','Home bill'),('परिवार की फोटो','Family photo'),
            ('रेल टिकट','Train ticket'),('पानी का बिल','Water bill'),
            ('बस पास','Bus pass'),('किताबों की सूची','Reading list'),
            ('घर का नक्शा','House plan'),('खेल दिवस','Sports day'),
            ('वार्षिक रिपोर्ट','Annual report'),('दुकान की रसीद','Shop receipt'),
            ('यात्रा योजना','Travel plan'),('संगीत कक्षा','Music class'),
            ('जन्मदिन का निमंत्रण','Birthday invitation'),('छुट्टी का आवेदन','Leave request'),
            ('परीक्षा का समय','Exam schedule'),('बिजली का बिल','Electricity bill')]


def fixtures():
    """Stable 20-topic order for each of the three synthetic font styles."""
    for style in range(3):
        for topic, (hi, en) in enumerate(LABELS):
            i = style * len(LABELS) + topic
            yield i, (hi + " नमूना", en + " " + str(2016 + i // 6))


def benchmark(degraded=False,low_light=False):
    from preprocess import prepare
    from PIL import ImageFilter
    errors=[0,0]
    counts=[0,0]
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'sample.png'
        for i, lines in fixtures():
            image=Image.new('RGB',(1000,260),'white')
            draw=ImageDraw.Draw(image)
            for j,text in enumerate(lines):
                font=ImageFont.truetype('/usr/share/fonts/truetype/noto/Noto'+('Serif' if i//20==1 else 'Sans')+('Devanagari' if j==0 else '')+('-Bold.ttf' if i>=40 else '-Regular.ttf'),42+i%5)
                draw.text((40,12+j*108),text,font=font,fill='#161616')
            if degraded:
                import random
                rng=random.Random(i)
                for _ in range(1200):
                    draw.point((rng.randrange(1000),rng.randrange(260)),fill='gray')
                image=image.transform(image.size,Image.Transform.PERSPECTIVE,(1,.02,0,.01,1,0,.00003,.00001),Image.Resampling.BILINEAR,fillcolor='white')
                image=image.resize((800,208)).filter(ImageFilter.GaussianBlur(0.6)).rotate(i%5-2,fillcolor='white',expand=True)
                image=image.point(lambda x: 12+x*0.31 if low_light else 60+x*0.6)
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
    benchmark(True,low_light=True)
