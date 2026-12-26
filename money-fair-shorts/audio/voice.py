"""Voice-over with Kokoro (free, Apache-2.0). Each line is its own take, so every beat's start time is exact.
Usage: python audio/voice.py <folder with kokoro.onnx and voices.bin> [video names]"""
import json,sys,os,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); m=sys.argv[1]; k=Kokoro(m+'/kokoro.onnx',m+'/voices.bin'); S=json.load(open(root+'/script.json')); LEAD=.25
for name,v in S.items():
    if sys.argv[2:] and name not in sys.argv[2:]: continue
    out=[np.zeros(int(LEAD*24000))]; t=LEAD; beats=[]
    for i,(id,text,gap) in enumerate(v['lines']):
        a,sr=k.create(text,voice=v['voice'],speed=v['speed'],lang='en-us'); n=np.where(np.abs(a)>.01)[0]; a=a[max(0,n[0]-240):n[-1]+1200]
        beats.append(dict(id=id,text=text,start=round(t,3),end=round(t+len(a)/sr,3))); out+= [a,np.zeros(int(gap*sr))]; t+=len(a)/sr+gap
    a=np.concatenate(out).astype('float32'); a*=.89/np.abs(a).max(); os.makedirs(f'{root}/audio/{name}',exist_ok=True); sf.write(f'{root}/audio/{name}/voice.wav',a,24000); json.dump(dict(duration=round(len(a)/24000,2),beats=beats),open(f'{root}/audio/{name}/beats.json','w'),indent=1); print(name,round(len(a)/24000,1),'s',[(b['id'],b['start']) for b in beats])
