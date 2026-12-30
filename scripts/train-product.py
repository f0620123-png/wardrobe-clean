"""Offline only. Run from repo root with the first Parquet shard of
https://huggingface.co/datasets/ashraq/fashion-product-images-small/tree/3859c76db2f6f3d3b9a3863345e3ccdbff75879d/data
Uses DuckDB, Pillow, numpy, scikit-learn and Node. No photographs shipped.
"""
import subprocess,sys,io,json,duckdb
import numpy as np
from PIL import Image
from sklearn.neural_network import MLPClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
groups={'上衣':'Tshirts Shirts Tops Sweatshirts Sweaters','長褲':'Jeans Trousers Track_Pants Leggings','短褲':'Shorts','外套':'Jackets','洋裝':'Dresses Kurtas','球鞋':'Casual_Shoes Sports_Shoes','高跟鞋':'Heels','涼鞋':'Sandals Flip_Flops','手錶':'Watches','包包':'Handbags Clutches','後背包':'Backpacks','皮帶':'Belts','太陽眼鏡':'Sunglasses','皮夾':'Wallets','襪子':'Socks','棒球帽':'Caps','其他':'Briefs Bra Necklaces Rings Ties Perfume_and_Body_Mist Earrings Formal_Shoes Flats'}
mapping={k.replace('_',' '):g for g,tags in groups.items() for k in tags.split()}
labels=[]
data=bytearray()
for tag,image in duckdb.read_parquet(sys.argv[1]).project('articleType,image').fetchall():
    if tag not in mapping: continue
    im=Image.open(io.BytesIO(image['bytes'])).convert('RGBA').resize((60,80))
    data.extend(im.tobytes())
    labels.append(mapping[tag])
raw=subprocess.check_output(['node','scripts/product-features.mjs'],input=data)
X=np.frombuffer(raw,dtype=np.float32).reshape(-1,295)
names,labels=np.unique(labels,return_inverse=True)
a,b,c,d=train_test_split(X,labels,test_size=.2,random_state=21,stratify=labels)
model=MLPClassifier(hidden_layer_sizes=(56,),max_iter=70,early_stopping=True,random_state=19,learning_rate_init=.003).fit(a,c)
probs=model.predict_proba(b)
ok=probs.max(axis=1)>=.85
print(len(a),len(d),ok.sum(),classification_report(names[d[ok]],names[probs[ok].argmax(axis=1)],zero_division=0))
def pack(matrix):return np.round(matrix.astype(float),5).tolist()
with open('src/lib/productWeights.json','w') as f:
    json.dump(dict(labels=names.tolist(),layers=[dict(w=pack(w.T),b=pack(bias)) for w,bias in zip(model.coefs_,model.intercepts_)]),f,separators=(',',':'))
