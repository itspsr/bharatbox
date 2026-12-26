"""Synthetic printed English text, multilingual queries. Requires Pillow and Tesseract."""
from io import BytesIO
from tempfile import TemporaryDirectory
from time import perf_counter
from uuid import uuid4
from contextlib import closing
from PIL import Image,ImageDraw,ImageFont
from local_index import private_path,database,ocr,sync,rank

def measure():
    fixtures=['CAR INSURANCE','PAPA PAN','GOA TRIP 2025','RED CAR','DOG','BEACH','PHONE BILL','SHOP RECEIPT']
    queries=[('car insurance',0),('पापा का पैन',1),('Goa ki trip 2025',2),('लाल कार',3),
             ('कुत्ता',4),('beach',5),('phone bilL',6),('shop reciept',7)]
    entries=[dict(id=str(uuid4()),version=str(uuid4()),archived=False,media='photo') for _ in fixtures]
    labels={e['id']:name for e,name in zip(entries,fixtures)}
    def infer(uid,version):
        image=Image.new('L',(750,130),255)
        ImageDraw.Draw(image).text((22,22),labels[uid],fill=0,font=ImageFont.truetype('DejaVuSans.ttf',60))
        data=BytesIO()
        image.save(data,format='PNG')
        return ocr(data.getvalue(),'eng'),[]
    with TemporaryDirectory() as tmp,closing(database(private_path(tmp,'local',uuid4()))) as db:
        sync(db,lambda _:dict(items=entries,next=None),infer,'ocr')
        hits=0
        start=perf_counter()
        for query,index in queries:
            results=rank(db,query)
            if results and results[0][1][0]==entries[index]['id']:
                hits+=1
        print('Precision@1 and recall@1:',hits,'/',len(queries),'mean ms:',round((perf_counter()-start)*1000/len(queries),3))

if __name__=='__main__':
    measure()
