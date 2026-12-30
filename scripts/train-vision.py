"""Train a local product classifier, without shipping photos.
Arguments: MobileNetV3-small ONNX, train shard, evaluation shard, scratch directory.
See public/models/NOTICE.txt for source revisions. Dependencies: numpy, pillow,
duckdb, onnx 1.17, onnxruntime 1.20.1, scikit-learn.
"""
import io,sys,json
from pathlib import Path
import duckdb, onnx, onnxruntime as ort
import numpy as np
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.preprocessing import normalize
from onnx import helper as H, numpy_helper as N
source,train,test,tmp=sys.argv[1:]
groups={'T恤':'Tshirts','襯衫':'Shirts','上衣':'Tops Tunics','毛衣':'Sweaters','大學T':'Sweatshirts','牛仔褲':'Jeans','長褲':'Trousers Track_Pants Leggings','短褲':'Shorts','外套':'Jackets','洋裝':'Dresses Kurtas','球鞋':'Casual_Shoes Sports_Shoes','高跟鞋':'Heels','涼鞋':'Sandals Flip_Flops','手錶':'Watches','包包':'Handbags Clutches','後背包':'Backpacks','皮帶':'Belts','太陽眼鏡':'Sunglasses','皮夾':'Wallets','襪子':'Socks','棒球帽':'Caps','領帶':'Ties','內衣':'Bra','其他':'Briefs Necklaces Rings Perfume_and_Body_Mist Earrings Formal_Shoes Flats'}
mapping={k.replace('_',' '):g for g,tags in groups.items() for k in tags.split()}
model=onnx.load(source)
graph=model.graph
del graph.node[-5:]
del graph.output[:]
keep={k for n in graph.node for k in n.input}
for t in list(graph.initializer):
    if t.name not in keep: graph.initializer.remove(t)
graph.node.append(H.make_node('Flatten',[graph.node[-1].output[0]],['features']))
graph.output.append(H.make_tensor_value_info('features',1,[None,576]))
options=ort.SessionOptions()
options.intra_op_num_threads=2
sess=ort.InferenceSession(model.SerializeToString(),options)
def extract(path):
    cache=Path(tmp)/(Path(path).stem+'-160.npz')
    if cache.exists():
        c=np.load(cache)
        return c['X'],c['y']
    data=[]; labels=[]; feats=[]
    def run():
        x=(np.asarray(data,dtype=np.float32)/255-[.485,.456,.406])/[.229,.224,.225]
        feats.append(sess.run(None,{'pixel_values':x.transpose(0,3,1,2).astype(np.float32)})[0])
        data.clear()
    for tag,image in duckdb.read_parquet(path).project('articleType,image').fetchall():
        if tag not in mapping:continue
        data.append(np.asarray(Image.open(io.BytesIO(image['bytes'])).convert('RGB').resize((160,160),Image.Resampling.BILINEAR)))
        labels.append(mapping[tag])
        if len(data)==32:run()
        if len(labels)%4000==0:print(path,len(labels),flush=True)
    if data:run()
    X=normalize(np.concatenate(feats))
    np.savez(cache,X=X,y=labels)
    return X,np.array(labels)
X,y=extract(train)
cls=LogisticRegression(max_iter=300,C=45,class_weight='balanced',tol=1e-5).fit(X,y)
del graph.output[:]
graph.initializer.extend([N.from_array(cls.coef_.astype('float32'),'head'),N.from_array(cls.intercept_.astype('float32'),'bias')])
graph.node.extend([H.make_node('LpNormalization',['features'],['unit'],axis=1,p=2),H.make_node('Gemm',['unit','head','bias'],['scores'],transB=1),H.make_node('Softmax',['scores'],['probabilities'],axis=1)])
graph.output.append(H.make_tensor_value_info('probabilities',1,[None,len(cls.classes_)]))
onnx.checker.check_model(model)
onnx.save(model,'public/models/wardrobe-v2.onnx')
Path('src/lib/productLabels.json').write_text(json.dumps(cls.classes_.tolist(),ensure_ascii=False)+'\n')
print('saved',flush=True)
xt,yt=extract(test)
probs=cls.predict_proba(xt)
pred=cls.classes_[probs.argmax(1)]
for threshold in [0,.40,.65]:
    selected=probs.max(1)>=threshold
    print(threshold,selected.sum(),len(yt),classification_report(yt[selected],pred[selected],zero_division=0))
