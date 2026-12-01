# Builds the growing step sets (seq-<set>-N.mp3) from one clean note sample per instrument (notes/<inst>.mp3).
# Needs helper modules noteinfo.py / slice2.py from the working tools folder (pitch + loading); kept as reference.
import numpy as np,subprocess,os
from scipy.signal import resample
from noteinfo import pitch
from slice2 import load,SR
P=[0,2,4,7,9,12,14,16,19,21]
TON={'forest':2,'butterfly':2,'sea':5,'snow':10}
SETS={
 'forest-flowers':('musicbox',[2,3,4,5]),'forest-berries':('kalimba',[0,2,4]),'forest-bunny':('tongue',[0,1,2,4]),
 'forest-lanterns':('glock',[2,4,5]),'forest-stars':('celesta',[0,2,3,4,5]),
 'sea-boats':('tongue',[0,1,3]),'sea-shells':('harp',[4,3,2,1,0]),'sea-lamps':('vibes',[0,2,4]),'sea-stars':('harmonic',[1,2,3,4,5]),
 'snow-penguins':('tongue',[0,1,2,3,5]),'snow-snowballs':('kalimba',[0,2,5]),'snow-lanterns':('crystal',[2,3,5]),'snow-stars':('musicbox',[0,2,4,3,5]),
 'butterfly-sip':('kalimba',[2,3,4]),'butterfly-close':('harp',[5,4,3,2,0]),'butterfly-lamps':('vibes',[0,1,3]),'butterfly-stars':('celesta',[0,2,3,4,5]),
}
samples={}
for f in os.listdir('notes'):
    x=load('notes/'+f);m=x.mean(1);p,_=pitch(m)
    env=np.abs(m);pk=env.max();st=int(np.argmax(env>pk*0.05))
    # trim tail where it is 55 dB down, fade out
    rms=np.array([np.sqrt(np.mean(m[i:i+2205]**2)) for i in range(0,len(m),2205)])
    end=len(m)
    for i in range(len(rms)-1,0,-1):
        if rms[i]>pk*10**(-55/20): end=min(len(m),(i+1)*2205);break
    y=x[max(0,st-44):end].copy();fo=min(len(y),int(0.3*SR));y[-fo:]*=np.linspace(1,0,fo)[:,None]
    samples[f[:-4]]=(y,69+12*np.log2(p/440))
def note(inst,midi):
    y,m0=samples[inst];r=2**((midi-m0)/12)
    return resample(y,max(1,int(len(y)/r)),axis=0)
os.makedirs('sets',exist_ok=True)
for name,(inst,deg) in SETS.items():
    world=name.split('-')[0];m0=samples[inst][1]
    # tonic in the sample's register (keeps shifts small)
    base=min((TON[world]+12*o for o in range(2,8)),key=lambda t:abs(t+P[deg[0]]-m0+3))
    n=len(deg);gap=0.17
    for k in range(1,n+1):
        notes=[(i*gap,base+P[deg[i]],0.5 if i<k-1 else 1.0) for i in range(k)]
        if k==n: # the last one resolves: a soft chord rings out under the phrase
            t=k*gap+0.12;notes+=[(t,base+c,0.42) for c in (0,4,7)]+[(t+0.03,base+12,0.32)]
        L=int((max(t for t,_,_ in notes)+3.2)*SR);out=np.zeros((L,2))
        for t,mi,g in notes:
            s=note(inst,mi);i=int(t*SR);j=min(L,i+len(s));out[i:j]+=g*s[:j-i]
        out/=max(1e-6,np.abs(out).max());out*=0.5
        tail=np.where(np.abs(out).max(1)>1e-3)[0][-1]+int(0.05*SR);out=out[:tail]
        fn=f'sets/{name}-{k}.mp3'
        subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libmp3lame','-q:a','2',fn],input=out.astype(np.float32).tobytes(),check=True)
    print(name,inst,'base',base,'steps',n)
