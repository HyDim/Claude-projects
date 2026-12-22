"""Fairground-organ music and sound effects made from plain maths (no samples), mixed under the voice.
Usage: python audio/mix.py [video names]   writes audio/<name>/mix.wav at about -15 LUFS"""
import json,sys,os,subprocess,re,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
SR=48000; root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R=np.random.default_rng(5)
def T(d): return np.arange(int(d*SR))/SR
def bp(x,a,b,n=2): return sosfilt(butter(n,[a,b],'band',fs=SR,output='sos'),x)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def env(t,a,d): return np.minimum(1,t/a)*np.exp(-t/d)
# ---- instruments
def pipe(m,d,v=1):
    t=T(d+.09); f=hz(m)*(1+.004*np.sin(2*np.pi*5.6*t)); p=2*np.pi*np.cumsum(f)/SR
    return v*(np.sin(p)+.42*np.sin(2*p)+.22*np.sin(3*p)+.1*np.sin(5*p)+.05*R.standard_normal(len(t))*np.exp(-t/.02))*np.minimum(1,t/.012)*np.clip((d+.09-t)/.09,0,1)
def glock(m,d=.9,v=1): t=T(d); f=hz(m); return v*(np.sin(2*np.pi*f*t)*np.exp(-t/.35)+.35*np.sin(2*np.pi*f*2.76*t)*np.exp(-t/.09))*np.minimum(1,t/.002)
def tuba(m,d=.3,v=1): t=T(d); f=hz(m); return v*(np.sin(2*np.pi*f*t)+.5*np.sin(4*np.pi*f*t)+.25*np.sin(6*np.pi*f*t))*env(t,.012,.16)
def snare(v=1): t=T(.14); return v*bp(R.standard_normal(len(t)),1400,7000)*np.exp(-t/.035)
# ---- effects
def ding(k=0): t=T(.6); f=1760*2**(k/12); return .5*(np.sin(2*np.pi*f*t)+.6*np.sin(2*np.pi*f*1.5*t)*(t>.045)+.3*np.sin(2*np.pi*f*2.7*t))*np.exp(-t/.13)
def plop(k=0): t=T(.28); f=(260+40*k)*(1+1.5*t/.28); return .7*np.sin(2*np.pi*np.cumsum(f)/SR)*env(t,.006,.07)+.12*bp(R.standard_normal(len(t)),500,2500)*np.exp(-t/.05)
def splash(): t=T(.7); return .8*bp(R.standard_normal(len(t)),350,4200)*env(t,.01,.17)
def pop(k=0): t=T(.12); f=(420+60*k)*np.exp(-t/.05)+180; return .6*np.sin(2*np.pi*np.cumsum(f)/SR)*env(t,.002,.035)
def whoosh(d=.45): t=T(d); n=R.standard_normal(len(t)); m=np.sin(np.pi*t/d)**2; return .55*(bp(n,300,1200)*(1-t/d)+bp(n,900,4500)*(t/d))*m
def thud(): t=T(.5); f=110*np.exp(-t/.09)+46; return 1.0*np.sin(2*np.pi*np.cumsum(f)/SR)*env(t,.002,.14)+.2*lp(R.standard_normal(len(t)),900)*np.exp(-t/.04)
def wah(): t=T(1.0); f=np.where(t<.45,233,196)*(1-.05*np.clip(t-.45,0,1)); p=2*np.pi*np.cumsum(f)/SR; x=sum(np.sin(k*p)/k for k in range(1,9)); return .32*lp(x,1100)*np.minimum(1,t/.02)*np.clip((1-t)/.2,0,1)*(1-.7*np.exp(-((t-.45)/.03)**2))
def quack(k=0): t=T(.17); f=(330+45*k)*(1-.28*t/.17); p=2*np.pi*np.cumsum(f)/SR; x=np.sign(np.sin(p))*.5+np.sin(p)*.3; return .55*(bp(x,800,1500)+.7*bp(x,2100,3000))*env(t,.008,.09)
def ratchet(d=.7): 
    x=np.zeros(int((d+.1)*SR)); 
    for i in range(int(d/.055)): c=T(.02); j=int(i*.055*SR); x[j:j+len(c)]+=.35*bp(R.standard_normal(len(c)),1800,6000)*np.exp(-c/.004)
    return x
def hoof(k): t=T(.09); f=720 if k%2 else 560; return .5*np.sin(2*np.pi*f*t)*env(t,.001,.016)+.3*bp(R.standard_normal(len(t)),250,900)*np.exp(-t/.02)
def fan(): 
    x=np.zeros(int(1.2*SR))
    for i,(m,d) in enumerate([(67,.1),(72,.1),(76,.1),(79,.5)]): 
        for q in (0,-12): y=pipe(m+q,d,.3); j=int(i*.11*SR); x[j:j+len(y)]+=y
    return x
def roll(d): t=T(d); return .45*bp(R.standard_normal(len(t)),180,2600)*(.55+.45*np.sign(np.sin(2*np.pi*23*t)))*(.25+.75*t/d)
def tick(): t=T(.03); return .3*bp(R.standard_normal(len(t)),2500,8000)*np.exp(-t/.005)
# ---- music: an oom-pah-pah waltz with its own tune for each video
CH={'I':(0,4,7),'V':(7,11,14),'vi':(9,12,16),'IV':(5,9,12),'ii':(2,5,9),'V7':(7,11,17)}
def waltz(dur,key,bpm,seed,prog,cuts):
    q=np.random.default_rng(seed); beat=60/bpm; n=int(dur*SR)+SR*2; x=np.zeros(n)
    def add(t,y): j=int(t*SR); y=y[:max(0,n-j)]; x[j:j+len(y)]+=y
    bars=int(dur/(3*beat))+1; last=72; motif=[q.choice(3,3) for _ in range(4)]; rh=[q.permutation([[1,1,1],[1.5,.5,1],[2,0,1],[1,.5,.5]])[i%4] for i in range(4)]
    for b in range(bars):
        t0=b*3*beat; c=CH[prog[b%len(prog)]]; end=t0+3*beat>dur-.2
        if end: c=CH['I']
        quiet=any(a<=t0<z for a,z in cuts)
        add(t0,tuba(key-24+c[0]%12+12*(c[0]%12<4),.34,.55))
        if end: [add(t0,pipe(key+k,1.1,.12)) for k in CH['I']]; add(t0,glock(key+24,1.4,.3)); break
        for k in (1,2): [add(t0+k*beat,pipe(key+m,beat*.38,.075)) for m in c]; add(t0+k*beat,snare(.1))
        if quiet: continue
        t=t0
        for d,mi in zip(rh[b%4],motif[(b//2)%4]):
            if d>0:
                m=key+12+c[mi]%12; m=min([m,m+12],key=lambda z:abs(z-last)); last=m; add(t,pipe(m,d*beat*.86,.17)); add(t,glock(m+12,.8,.075)); t+=d*beat
    return x[:int(dur*SR)]
def events(name,b,W,end):
    s=lambda k:b[k]['start']; E=[]; r=np.random.default_rng(3)
    if name=='grid-bot':
        h0=s('how')+.9; st=(s('test')-h0)/7
        pays=[.45,1,1.5,1.95,2.35,h0+st*1.7,h0+st*3.7,h0+st*5.7,s('app')+.15,s('app')+.5,s('app')+.85,W('seven','app')+.25,W('seven','app')+.55]
        for i,p in enumerate(pays): E+=[(p,ding(i%5),.34),(p+.6,ding(-5),.16)]
        E+=[(2.75+i*.22,plop(i%4),.3) for i in range(8)]+[(h0+st*(2*i+.7),plop(1),.28) for i in range(4)]
        E+=[(s('how')-.15,whoosh(),.4),(s('test')-.1,whoosh(),.35),(s('test')+1.42,plop(0),.5),(W('seven','app')-.05,fan(),.5),(s('account')-.05,whoosh(.6),.4),(W('33','account'),thud(),.8),(W('33','account')+.12,wah(),.62),(s('why')-.1,whoosh(),.3)]
        E+=[(s('why')+1.2+i*.13,plop(int(r.integers(0,5))),.24) for i in range(26)]
        c0=W('122','avg')-.35; E+=[(s('avg')-.12,whoosh(),.4),(W('lost','avg'),thud(),.7),(W('lost','avg')+.1,wah(),.5),(W('but','avg')-.2,whoosh(),.4)]+[(c0+i*.044,tick(),.55) for i in range(31)]+[(W('bot','avg')-.2,whoosh(.7),.4)]
        E+=[(W('23','avg')-.7+i*.07,ding(-7+i),.12) for i in range(12)]+[(W('135','avg')-1.35+i*.05,ding(-7+i*.7),.12) for i in range(30)]+[(W('135','avg')+.1,fan(),.4)]
        E+=[(s('ask')-.12,whoosh(),.35),(W('tank','ask')-.9,whoosh(.7),.3),(W('tank','ask')+.45,plop(0),.5),(W('tank','ask')+.75,plop(2),.35)]
    if name=='hundred-ducks':
        E+=[(.0,quack(0),.4),(.2,quack(3),.3),(1.6,whoosh(1.0),.35),(3.1,quack(1),.22),(4.4,quack(4),.22)]
        E+=[(s('three')-.05,fan(),.55)]+[(s('three')+.1+i*.14,quack(2+i),.4) for i in range(3)]+[(s('three')+.55,splash(),.25)]
        E+=[(s('five')+i*.11,plop(i%4),.5) for i in range(5)]+[(s('five')+.15,splash(),.4)]
        E+=[(s('wild')-.05,whoosh(.8),.35)]+[(s('wild')+.4+r.random()*.7,quack(int(r.integers(0,6))),.2) for _ in range(12)]+[(s('wild')+.7,splash(),.35)]+[(s('wild')+1.6+i*.21,quack(int(r.integers(0,6))),.13) for i in range(9)]
        E+=[(W('9','nine')-.05,fan(),.55)]+[(W('9','nine')+i*.06,quack(i%6),.25) for i in range(9)]
        E+=[(W('19','nineteen')-.1+i*.045,plop(int(r.integers(0,5))),.4) for i in range(19)]+[(W('19','nineteen'),thud(),.8),(W('19','nineteen')+.1,splash(),.5),(W('19','nineteen')+.65,wah(),.5)]
        E+=[(s('lesson')+.05,whoosh(1.0),.4)]+[(s('lesson')+.6+i*.05,tick(),.6) for i in range(14)]+[(s('source')-.05,whoosh(.7),.3),(s('source')+.32,pop(2),.4),(W('strong','source')-.05,pop(4),.5),(s('ask')-.12,whoosh(),.35),(s('ask')+.35,quack(3),.35),(W('sank','ask')-.95,whoosh(.9),.35),(W('sank','ask')-.05,thud(),.6),(W('sank','ask')+.5,plop(1),.5),(W('sank','ask')+.85,quack(0),.3)]
    if name=='copy-the-boss':
        E+=[(x-.35,whoosh(.4),.28) for x in(.95,2.35,3.6)]+[(x,ding(k),.4) for k,x in enumerate((.95,2.35,3.6))]+[(x,thud(),.25) for x in(.95,2.35,3.6)]
        E+=[(s('gold')-.12,whoosh(),.4),(s('gold')+.62,pop(1),.5),(s('gold')+1.0,ratchet(.6),.35),(W('nearly','gold')-.2,whoosh(.4),.3)]+[(W('nearly','gold')+i*.08,tick(),.7) for i in range(13)]+[(W('nearly','gold')+1.1,ding(5),.35),(s('blue')-.02,whoosh(.6),.35),(s('blue')+.66,pop(3),.5),(s('blue')+1.1,ratchet(.6),.35)]
        go=s('race')-.15; E+=[(go-.12,whoosh(),.45),(go,ding(5),.5)]+[(go+.1+i*.092,hoof(i),.4) for i in range(int((s('result')+.5-go)/.092))]+[(s('race')+.9,whoosh(),.3),(s('result')-.05,whoosh(.6),.35)]
        n1,n2=W('12.8%','result',0),W('12.8%','result',1); E+=[(n1-.05,ding(3),.5),(n1,thud(),.4),(n2-1.0,roll(1.0),.35),(n2-.03,ding(3),.5),(n2,thud(),.6),(n2+.05,fan(),.45)]
        E+=[(s('double')-.1,whoosh(),.35)]+[(W('six','double')+i*.07,pop(i),.45) for i in range(6)]+[(W('both','double')-.2+i*.07,pop(i),.45) for i in range(6)]
        E+=[(s('why')-.12,whoosh(),.35),(s('why')+.1,ratchet(4.6),.2),(W('but','why')-.1,whoosh(.7),.4),(W('but','why')+.35,wah(),.35),(s('ask')-.12,whoosh(),.35),(s('ask')+1.0,pop(4),.4),(W('what','ask')-.75,whoosh(.6),.3),(W('what','ask')+.5,ding(7),.4)]
    return E
SONG={'grid-bot':(60,156,11,['I','I','V','V','ii','V7','I','I']),'hundred-ducks':(65,168,24,['I','vi','IV','V','I','vi','ii','V7']),'copy-the-boss':(62,184,37,['I','IV','I','V','I','IV','V7','I'])}
QUIET={'grid-bot':('account','avg'),'hundred-ducks':('nineteen','source'),'copy-the-boss':('result','double')} # the tune stops here, only the beat goes on
def lufs(f):
    e=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; e=e[e.rindex('Summary'):]; return float(re.search(r'I:\s+(-?[\d.]+)',e)[1]),float(re.search(r'Peak:\s+(-?[\d.]+)',e)[1])
for name in sys.argv[1:] or SONG:
    d=f'{root}/audio/{name}'; J=json.load(open(d+'/beats.json')); b={x['id']:x for x in J['beats']}; ws=json.load(open(d+'/words.json')); nz=lambda s:re.sub(r'\.$','',re.sub(r'[^a-z0-9.%]','',s.lower()))
    def W(w,k,n=0): return [x['start'] for x in ws if b[k]['start']-.25<=x['start']<=b[k]['end']+.3 and nz(x['text'])==w][n]
    v,sr=sf.read(d+'/voice.wav'); v=resample_poly(v,2,1); v=sosfilt(butter(2,85,'high',fs=SR,output='sos'),v); v=v+.18*bp(v,2500,6500); N=len(v); dur=N/SR; v*=.8/np.abs(v).max()
    key,bpm,seed,prog=SONG[name]; q0,q1=QUIET[name]; cuts=[(b[q0]['start'],b[q1]['start'])]
    m=waltz(dur,key,bpm,seed,prog,cuts); m=np.pad(m,(0,max(0,N-len(m))))[:N]; m/=np.abs(m).max()
    e=np.abs(v); a=np.exp(-1/(SR*.18)); w=int(.02*SR); fr=np.array([e[i:i+w].max() for i in range(0,N,w)]); g=np.zeros(len(fr)); c=0
    for i,x in enumerate(fr): c=max(x,c*np.exp(-.02/.22)); g[i]=c
    duck=1-.62*np.clip(np.interp(np.arange(N),np.arange(len(g))*w,g)/.25,0,1); fx=np.zeros(N+3*SR)
    for t,y,k in events(name,b,W,dur): j=int(max(0,t)*SR); fx[j:j+len(y)]+=y*k
    fx=fx[:N]; mix=v+.42*m*duck+.62*fx*(.55+.45*duck); f=np.ones(N); k=int(.25*SR); f[-k:]=np.linspace(1,0,k); mix*=f
    st=np.stack([mix+.05*np.roll(m*duck,300),mix-.05*np.roll(m*duck,300)],1); out=d+'/mix.wav'; sf.write(out,st/np.abs(st).max()*.9,SR,subtype='PCM_24')
    for _ in range(3):
        I,P=lufs(out); x,_=sf.read(out); x=x*10**((-15-I)/20); q=.80; x=np.where(np.abs(x)>q,np.sign(x)*(q+(.86-q)*np.tanh((np.abs(x)-q)/(.86-q))),x); sf.write(out,x,SR,subtype='PCM_24')
    I,P=lufs(out); print(f'{name}: {dur:.1f}s  {I} LUFS  true peak {P} dB  music under voice {20*np.log10(np.std((.42*m*duck)[e>.05])/np.std(v[e>.05])):.0f} dB')
