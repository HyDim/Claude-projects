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
    wh=lambda *k:[(s(x)-.12,whoosh(),.38) for x in k]
    if name=='mattress-money':
        E+=[(.15,ratchet(.3),.3),(.5,whoosh(.8),.35),(1.72,thud(),.6),(W('shrink','hook')-.75,ratchet(.35),.35),(W('shrink','hook')-.4,whoosh(.5),.4),(W('shrink','hook')+.1,wah(),.5)]+[(2.1+i*.17,tick(),.8) for i in range(10)]
        E+=wh('same','basket','left','why','fair','ask')+[(W('but','same')+.2+i*.095,plop(i%5),.16) for i in range(20)]+[(W('ten','basket')+i*.27,ding(-7+i),.16) for i in range(10)]+[(W('130','basket')-.05,ding(7),.5),(W('130','basket'),thud(),.5)]
        E+=[(W('77%','left')-.55+i*.03,pop(i%5),.22) for i in range(23)]+[(W('77%','left')+.35,wah(),.55),(W('2.5%','why')-.05,ding(3),.4)]+[(W('mouse','why')-.1+i*.115,tick(),.7) for i in range(20)]+[(W('mouse','why')+.12+i*.62,pop(4),.35) for i in range(4)]
        E+=[(s('fair')+.45+i*.11,ding(i%6),.17) for i in range(12)]+[(W('rent','fair')-.05,fan(),.45),(W('buy','ask')-.05,pop(1),.4),(W('buy','ask')+.35,ding(-5),.35)]
    if name=='best-monkey':
        E+=[(i*.17+r.random()*.1,ding(int(r.integers(-3,8))),.1) for i in range(15)]+[(W('heads','hook')-.1,whoosh(.4),.35),(W('heads','hook'),ding(4),.45),(W('tails','hook')-.05,ding(-6),.45)]
        for k,a,z in(('best','262','194'),('next','221','382')): E+=[(s(k)-.12,whoosh(),.4)]+[(s(k)+.5+i*(W(z,k)-s(k)-.5)/36,plop(i%5),.13) for i in range(36)]+[(W(a,k)-.05,ding(4),.5),(W(z,k)-.05,ding(6),.5)]
        E+=[(W('262','best'),fan(),.45),(W('382','next')+.1,wah(),.6),(s('genius')-.05,fan(),.6),(s('genius')+.3,pop(4),.5),(W('so','genius')-.15,whoosh(.6),.4)]+[(W('so','genius')+.1+i*.13,quack(i%6),.22) for i in range(9)]
        E+=wh('why','runs','ask')+[(s('why')+i*.42,pop(i%5),.3) for i in range(6)]+[(W('one','why')-.05,ding(5),.5),(W('one','why')+.05,fan(),.35)]+[(s('runs')+.1+i*.05,tick(),.5) for i in range(int((W('5000','runs')+.4-s('runs'))/.05))]+[(W('1','runs')-.05,ding(2),.5),(W('1','runs'),thud(),.5),(W('how','ask')-.2,whoosh(.9),.4),(W('monkeys','ask'),pop(3),.4)]
    if name=='fast-ride':
        E+=[(W(k,'hook')-.05,ding(q),.45) for k,q in(('normal',0),('double',4),('triple',7))]+[(W(k,'hook'),whoosh(d),.3) for k,d in(('normal',.4),('double',.5),('triple',.6))]+wh('start','why','boom','end','ask')
        E+=[(s('start')+1.7+i*.07,tick(),.7) for i in range(int((s('crash')-s('start')-.7)/.07))]+[(W('109','crash')-.05,ding(3),.5),(W('42','crash')-.05,ding(-2),.5),(W('10','crash')-.05,thud(),.8),(W('10','crash')+.1,wah(),.6),(W('90%','why')-.05,thud(),.6),(W('10','why')-.05,ding(3),.5)]
        E+=[(s('boom')+.4+i*.09,ding(-10+int(i*.7)),.12) for i in range(32)]+[(s('boom')+.4,whoosh(2.6),.3),(W('58','boom')-.05,fan(),.6)]+[(W(k,'end')-.05,ding(q),.5) for k,q in(('959',2),('more',5),('604',-3))]+[(W('fall','ask')-.2,whoosh(.7),.55),(W('fall','ask')+.4,thud(),1.0),(W('fall','ask')+.75,ding(-8),.4)]
    if name=='night-shift':
        E+=[(.1+i*.115,ding(i%5-3),.17) for i in range(22)]+wh('race','test','cat','owl','catch','hold','loop')+[(W('day','race')-.1,ding(4),.4),(W('night','race')-.1,ding(-6),.45),(W('night','race')-.05,whoosh(.4),.3)]
        E+=[(W('1999','test')+.3+i*.055,tick(),.6) for i in range(20)]+[(W('99','cat'),plop(0),.6),(W('99','cat')+.15,wah(),.4)]+[(s('owl')+.45+i*.045,ding(-9+int(i*.8)),.13) for i in range(19)]+[(W('966','owl')-.05,fan(),.6)]
        E+=[(s('catch')+1.05+i*.62,ding((5,-4)[i%2]),.4) for i in range(int((s('hold')-s('catch')-1.05)/.62))]+[(s('fee')+.4+i*.075,plop(int(r.integers(0,5))),.2) for i in range(int((W('melts','fee')+.6-s('fee')-.4)/.075))]+[(W('away','fee')+.1,wah(),.5)]
        E+=[(s('hold')+.5+i*.05,ding(-9+int(i*.5)),.11) for i in range(int((W('959','hold')-s('hold')-.5)/.05))]+[(W('959','hold')-.05,ding(5),.5),(W('959','hold'),thud(),.5),(W('because','loop')-.2,whoosh(.7),.4),(W('because','loop')+.45,thud(),.4)]
    if name=='cheating-robot':
        E+=[(.05,thud(),.6),(.1,fan(),.5),(W('cheating','hook')-.05,thud(),.8),(W('cheating','hook')+.1,wah(),.5)]+wh('how','but','truth','test','result','hold','chart','ask')+[(s('how')+.2+i*.43,ding((-3,4)[i%2]),.32) for i in range(10)]
        E+=[(s('but')+.1,whoosh(.4),.45),(W('next','but')-.05,thud(),.6)]+[(s('truth')+i*.14,tick(),.8) for i in range(9)]+[(W('days','truth')+.15,ding(5),.5)]+[(W('away','test')-.3,plop(0),.5),(W('away','test')-.25,whoosh(1.0),.5),(W('away','test')+.4,wah(),.45)]
        E+=[(s('result')+i*.11,tick(),.7) for i in range(16)]+[(W('80','result')-.05,thud(),.8),(W('80','result')+.1,wah(),.5),(W('105','hold')-.05,ding(4),.5)]+[(s('chart')+.78+i*.27,plop(i%5),.4) for i in range(10)]+[(W('yes','ask'),ding(4),.45),(W('no','ask'),ding(-3),.45)]
    if name=='unlucky-duck':
        E+=[(.3,quack(2),.4),(.45,ding(-3),.4),(1.55,ding(-3),.4),(2.65,ding(-3),.4),(W('every','hook'),thud(),.4)]+wh('never','test','result','luck','fair','rule')+[(W('highest','never')-.3,whoosh(.4),.4),(W('highest','never')+.05,ding(7),.5),(W('highest','never')+.65,plop(0),.4),(W('but','never')+.35,quack(0),.45)]
        E+=[(s('test')+.35+i*.265,ding(i%6-4),.28) for i in range(9)]+[(s('crash')+.2,roll(1.6),.45),(W('almost','crash'),thud(),1.0),(W('gone','crash'),wah(),.55),(s('on')+.1,quack(1),.45)]+[(s('on')+.4+i*.12,ding(-8+i),.2) for i in range(18)]+[(W('2800','result')+.35,ding(0),.45),(W('14700','result')-.05,fan(),.6)]
        E+=[(s('luck')+i*.07,ding(-9+int(i*.6)),.11) for i in range(int((W('third','luck')-s('luck'))/.07))]+[(W('third','luck')-.1,ding(5),.5),(s('luck')+.1,quack(5),.35),(W('promise','fair')-.25,thud(),.5),(W('staying','rule')-.4,ding(4),.5),(W('staying','rule')+.4,quack(2),.4)]
    if name=='safety-button':
        E+=[(.05,ding(3),.4),(W('protects','hook'),ding(5),.3)]+[(W('ate','hook')-.1+i*.24,thud(),.55) for i in range(6)]+[(W('ate','hook')+.1+i*.045,plop(int(r.integers(0,5))),.2) for i in range(26)]+wh('how','but','test','stay','twist')
        E+=[(s('how')+i*.07,tick(),.6) for i in range(20)]+[(W('5%','how')-.05,ding(-5),.4),(W('press','how')+.02,thud(),.8),(W('press','how')+.2,whoosh(.6),.5),(W('out','how')+.15,plop(0),.5),(W('safe','how')-.1,ding(6),.5)]+[(s('but')+.2+i*.08,tick(),.45) for i in range(18)]+[(W('ticket','but')-.05,ding(1),.4)]+[(s('ticket')+i*.1,ding(-7+int(i*.6)),.2) for i in range(18)]+[(W('cost','ticket')+.25,wah(),.45)]
        E+=[(s('test')+.25+i*.07,plop(i%5),.32) for i in range(17)]+[(s('result')-.75,whoosh(.6),.4),(W('269','result')-.05,ding(1),.5)]+[(s('stay')+i*.05,ding(-10+int(i*.8)),.13) for i in range(20)]+[(W('959','stay')-.05,fan(),.6),(s('none')+.05,thud(),.7),(s('none')+.2,wah(),.5),(W('falls','none')-.05,plop(1),.5),(W('falls','none')+.2,plop(3),.5),(W('bigger','twist')-.1,thud(),1.0),(W('coin','twist')-.3,whoosh(.8),.5),(W('coin','twist')-.05,ding(6),.5),(W('flip','twist')+.8,ding(-4),.4)]
    if name=='ten-days':
        E+=[(W('10','hook'),thud(),.45)]+[(.15+i*.075,plop(int(r.integers(0,5))),.22) for i in range(32)]+[(W('disappears','hook')+.3,wah(),.5)]+wh('which','all','skip','cat','where','fair','loop')+[(s('which')+i*.1,tick(),.7) for i in range(16)]+[(W('which','which')-.05,ding(3),.4)]
        E+=[(s('all')+.4+i*.07,ding(-10+int(i*.45)),.12) for i in range(int((W('959','all')-s('all')-.35)/.07))]+[(W('959','all')-.05,ding(5),.5)]+[(W('10','skip')-.05+i*.04,plop(int(r.integers(0,5))),.24) for i in range(28)]+[(W('416','skip')-.05,thud(),.8),(W('416','skip')+.15,wah(),.5)]
        E+=[(s('cat')+.95+i*.16,pop(i%4),.45) for i in range(10)]+[(W('easy','cat')-.05,ding(6),.5)]+[(W('eight','where')-.05+i*.19,thud(),.45) for i in range(8)]+[(W('eight','where')+1.45,ding(-6),.4),(s('fair')+.65,plop(0),.5),(s('fair')+.95,whoosh(1.2),.4),(W('arrive','fair')-.1,ding(-2),.45),(W('seat','loop'),ding(4),.4),(W('because','loop')-.1,whoosh(.7),.4),(W('because','loop')+.6,thud(),.4)]
    if name=='joke-coins':
        E+=[(.02,whoosh(.5),.45),(.5,thud(),.8),(.55,ding(-3),.5),(1.0,fan(),.4),(W('shouting','hook')-.25,whoosh(.5),.4)]+[(W('shouting','hook')+i*.13,quack(int(r.integers(0,6))),.22) for i in range(13)]+wh('test','mid','btc','ask')
        E+=[(W('23','test')-.4+i*.045,plop(i%5),.22) for i in range(23)]+[(W('buy','test'),ding(2),.4)]+[(W('wait','test')+i*.09,tick(),.7) for i in range(9)]+[(W('15','lost')-.05+i*.035,pop(int(r.integers(0,3))),.2) for i in range(15)]+[(W('10','lost')-.05+i*.04,plop(0),.25) for i in range(10)]+[(W('10','lost'),thud(),.7),(W('10','lost')+.35,wah(),.5)]
        E+=[(W('two','won')-.05,ding(5),.5),(W('two','won')+.07,ding(8),.5),(W('two','won')+.1,fan(),.5),(W('44%','mid')-.7,whoosh(.5),.4),(W('44%','mid')-.03,thud(),.6),(s('btc')+.1,ding(1),.4)]+[(W('17','btc')-.05+i*.03,pop(i%4),.18) for i in range(17)]+[(s('ask')+.2+i*.15,quack(int(r.integers(0,6))),.16) for i in range(12)]+[(W('who','ask')-.15,whoosh(.8),.4),(W('before','ask')+.6,quack(2),.4)]
    if name=='seven-of-ten':
        H=[1,1,0,1,1,1,0,1,0,1]
        for a,d in((.35,.23),(s('hits')+.05,.17)): E+=[(a+i*d,pop(3),.4) for i in range(10)]+[(a+(i+1)*d,ding(i%5) if h else tick(),.3 if h else .8) for i,h in enumerate(H)]
        E+=[(W('loses','hook')-.35,whoosh(.4),.35),(W('loses','hook')+.1,wah(),.55)]+[(W('loses','hook')-.2+i*.09,ding(-6+i%5),.12) for i in range(12)]+wh('rule','hits','fee','free','ask')+[(s('rule')+.2,whoosh(1.2),.3),(W('dip','rule')-.03,plop(0),.5),(W('buy','rule'),pop(1),.4),(W('sell','rule'),pop(4),.4),(W('bounce','rule')-.03,ding(6),.4),(W('100','rule')-.1,ding(2),.35),(W('12','rule')-.05,ding(4),.35),(W('nice','hits'),fan(),.45)]
        E+=[(W('1','fee',k)-.2,whoosh(.35),.25) for k in(0,1)]+[(W('1','fee',k)+.2,ding(-4),.5) for k in(0,1)]+[(W('1','fee',1)+1.15+i*.09,ding(-7+i%4),.2) for i in range(14)]+[(s('result')-.05,whoosh(.5),.35),(W('14','result')-.05,thud(),.8),(W('14','result')+.1,wah(),.6)]
        E+=[(W('2','free')-.15+i*.15,plop(i),.45) for i in(0,1)]+[(W('15','free')-.93+i*.07,plop(i%5),.3) for i in range(15)]+[(W('15','free')-.05,fan(),.5),(W('click','ask')-.05,thud(),.7),(W('click','ask')+.02,pop(0),.6),(W('click','ask')+.45,ding(-4),.5)]
    if name=='snail-mail':
        E+=[(.1,fan(),.35),(W('can','hook')-.3,whoosh(.5),.4),(W('can','hook')+.2,quack(3),.4),(W('copy','hook'),pop(3),.4)]+wh('snail','late','test','result','fast','ask')+[(s('snail')+.3+i*.42,plop(0),.2) for i in range(11)]+[(W('report','snail')+i*.105,tick(),.7) for i in range(26)]+[(W('four','snail')+.05,ding(3),.5)]
        E+=[(s('late')+.05+i*.09,pop(i),.35) for i in range(5)]+[(W('five','late')-.1,ding(-5),.5),(W('deadline','late'),thud(),.7),(W('deadline','late')+.12,wah(),.45)]+[(W('8000','test')-.4+i*.1,pop(int(r.integers(0,5))),.22) for i in range(40)]+[(W('2014','test')+.1,ding(5),.45),(W('three','test')-.1,ding(2),.4)]
        E+=[(s('result')+.1,whoosh(2.2),.3),(W('behind','result')-.6,whoosh(.6),.35),(W('0.5%','result')-.3,pop(2),.45),(W('0.5%','result')-.02,thud(),.55),(W('no','fast')+.18,whoosh(1.0),.6),(W('no','fast')+.3,thud(),.6)]+[(W('no','fast')+.4+i*.13,hoof(i),.25) for i in range(24)]+[(W('zero','fast')-.1,ding(-2),.5),(W('zero','fast'),wah(),.35),(W('good','ask')-.1,ding(5),.45),(W('just','ask')-.05,ding(-1),.45),(W('famous','ask')+.6,quack(1),.35)]
    if name=='gold-race':
        E+=[(.05,whoosh(1.0),.4),(W('gold','hook')-.05,ding(4),.45),(W('stocks','hook')-.05,ding(-1),.45),(W('gold','go')-.1,whoosh(.6),.4),(W('stocks','go')-.1,whoosh(.6),.4)]+wh('early','mid','end','twist','wait','last')+[(s('early')+.1+i*.11,ding(-9+i),.14) for i in range(8)]
        E+=[(W('crash','early')-.1,thud(),.9),(W('crash','early')+.05,roll(.9),.35),(W('past','early')-.35,whoosh(.7),.55),(W('past','early')+.1,ding(6),.5)]+[(s('mid')+.2+i*.075,tick(),.6) for i in range(int((W('up','mid')-s('mid')-.1)/.075))]+[(W('up','mid')+.05,ding(5),.45),(W('959','end')-.05,ding(2),.5),(W('1136','end')-.05,fan(),.65)]
        E+=[(s('twist')+.3+i*.05,tick(),.7) for i in range(int((W('1980','twist')-s('twist')-.2)/.05))]+[(W('1980','twist')-.05,thud(),.8),(s('wait')+.2,wah(),.45)]+[(s('wait')+.6+i*.09,tick(),.5) for i in range(int((W('even','wait')-s('wait')-.6)/.09))]+[(W('even','wait')-.05,ding(-4),.5),(W('sight','last')-.5,whoosh(1.0),.5),(W('sight','last')+.25,ding(9),.35)]
    if name=='all-at-once':
        j=W('jumps','race'); d0=W('adds','race')
        E+=[(.05,ding(3),.4),(W('today','hook')-.05,thud(),.45),(W('bit','hook')-.05,plop(3),.45),(j-.05,whoosh(.65),.5),(j+.6,splash(),.9),(j+.62,thud(),.5)]+wh('fear','test','why','crash','rule')+[(d0+.3+i*.42,plop(i%5),.45) for i in range(3)]+[(W('feels','fear'),quack(1),.4),(W('fall','fear')-.2,roll(1.0),.4),(W('tomorrow','fear')+.2,quack(4),.4)]
        a,z=W('once','test')-.1,W('4','result'); E+=[(a+i*.06,ding(-10+int(i*17*.06/(z-a))),.13) for i in range(int((z-a)/.06))]+[(z-.03,fan(),.6)]
        E+=[(W('rose','why')-.1,whoosh(.8),.4),(W('rose','why')+.05,ding(5),.4),(W('waiting','why')-.05,quack(0),.45),(W('waiting','why')+.35,ding(-5),.35),(W('crash','crash')-.05,roll(1.3),.45),(W('crash','crash')+.3,thud(),.9),(W('235','crash')-.05,thud(),.6),(W('235','crash')+.15,wah(),.55),(W('made','crash')-.05,ding(5),.5),(W('made','crash')+.3,quack(4),.4),(W('split','rule')-.05,fan(),.45)]+[(s('rule')+.5+i*.55,plop(i%4),.35) for i in range(4)]
    if name=='lucky-coin':
        E+=[(.45,ding(8),.35),(.5,whoosh(.8),.35),(W('60%','hook')+.05,ding(4),.45)]+[(1.2+i*.05,plop(i%5),.22) for i in range(9)]+[(W('and','hook'),whoosh(1.0),.4),(W('broke','hook')-.05,thud(),.9),(W('broke','hook')+.05,wah(),.55)]+[(W('broke','hook')+.05+i*.05,ding(-9+i%7),.13) for i in range(12)]+wh('test','why','fix','ask')
        E+=[(s('test')+i*.055,pop(i%5),.2) for i in range(14)]+[(W('61','test')-.1,ding(0),.4),(W('25','test')-.1,ding(3),.4),(W('half','test')-.1,ding(5),.4),(s('knew')+.05,quack(3),.3),(W('odds','knew')-.05,ding(2),.4),(W('finance','knew')-.05,quack(1),.35)]
        g0,rv=b['guess']['end'],s('reveal'); E+=[(W(k,'guess')-.1,ding(q),.5) for k,q in(('none',0),('six',3))]+[(W('or','guess')+.05,ding(6),.5)]+[(g0+(rv-g0)*i/5,tick(),1.5) for i in range(5)]+[(rv-.03,thud(),1.0),(rv,wah(),.5)]+[(rv+.1+i*.05,quack(int(r.integers(0,6))),.2) for i in range(17)]
        E+=[(W('all','why')-.2,whoosh(.4),.35),(W('all','why'),whoosh(.9),.35),(W('flip','why')+.25,thud(),.9),(W('flip','why')+.35,wah(),.4),(W('and','why')-.1,pop(2),.5),(W('tails','why')-.1,whoosh(.6),.35),(W('tails','why')+.5,ding(-6),.5)]+[(s('fix')+.4+i*.5,ding((3,4,-5,4,5,-5,6)[i]),.38) for i in range(7)]+[(s('fix')+.3+i*.1,plop(i%5),.2) for i in range(int((W('250','fix')-s('fix')-.3)/.1))]+[(W('250','fix')-.05,fan(),.65),(W('25','ask')-.05,ding(2),.45),(W('first','ask')-.05,ding(6),.45)]
    if name=='old-notes':
        E+=[(.1+i*.5,thud(),.35) for i in range(4)]+[(W('die','hook')-.05,thud(),.7)]+[(W(k,'guess')-.05,ding(q),.5) for k,q in(('one',0),('ten',3),('hundred',6))]; g0,rv=b['guess']['end'],s('reveal'); E+=[(g0+(rv-g0)*i/5,tick(),1.5) for i in range(5)]
        E+=[(rv-.03,whoosh(.45),.6),(rv+.42,thud(),1.0),(rv+.5,ratchet(1.3),.7),(rv+.9,wah(),.35),(W('six','reveal')-.6,ding(-3),.45)]+wh('how','one','old','twist')+[(s('how')+.3+i*.62,pop(i%4),.35) for i in range(6)]+[(W('checked','how')-.05,ding(5),.45),(W('worn','how')-.1,ding(-7),.55),(W('worn','how')-.05,thud(),.5),(W('into','how'),whoosh(.6),.5),(W('shredder','how')+.17,thud(),.9),(W('shredder','how')+.22,ratchet(.7),.7)]
        a,z=s('one'),W('seven','one'); E+=[(a+(z-a)*(i+.5)/7,plop(i%5),.4) for i in range(7)]+[(z-.05,fan(),.45)]; a,z=s('old')+.1,W('24','old'); E+=[(a+(z-a)*(i+.5)/17,plop(i%5),.28) for i in range(17)]+[(z-.05,ding(5),.5),(W('spend','old')-.5,whoosh(.6),.4),(W('keep','old')+.08,thud(),.9),(W('keep','old')+.3,pop(0),.4)]
        E+=[(s('twist')+.35+i*.15,pop(i%5),.42) for i in range(9)]+[(W('more','twist')+.1,ding(4),.45),(W('ones','twist')-.2,ding(-3),.4)]+[(W('hiding','twist')+.05+i*.05,plop(i),.35) for i in range(4)]
    if name=='stone-money':
        t0=W('took','storm')-.15
        E+=[(.05,whoosh(.5),.35),(.12,thud(),.4),(.62,splash(),1.0),(.68,thud(),.6)]+[(.95+i*.13,pop(int(r.integers(0,5))),.25) for i in range(9)]+[(1.95,thud(),.5),(W('rich','hook')-.05,ding(6),.5)]+wh('what','storm','agree')+[(W('stone','what')-.05,thud(),.6),(W('12','what')-.4,whoosh(.45),.4),(W('12','what')-.02,ding(4),.45)]
        E+=[(s('storm'),roll(.9),.45),(t0-.05,thud(),1.0),(t0+.5,splash(),.9)]+[(t0+.8+i*.13,pop(int(r.integers(0,5))),.25) for i in range(10)]+[(W('whose','agree')-.35+i*.05,ding(-6+i),.2) for i in range(9)]+[(W('whose','agree')-.05,ding(6),.4),(W('good','loop')-.05,ding(3),.45),(W('even','loop')-.35,whoosh(.8),.4),(W('even','loop')+.3,splash(),.4)]
    if name=='one-more-bid':
        ho=[.55,1.2,1.8,2.45]; ak=[s('ask')+x for x in(.1,.4,.7,1.0,1.3)]; g0=W('gone','trap')-.05; o=W('one','trap')
        E+=[(.05,whoosh(.45),.35)]+[(x,pop(i),.5) for i,x in enumerate(ho)]+[(x+.2,thud(),.45) for x in ho]+[(x+.16,ding(i),.3) for i,x in enumerate(ho)]+[(W('win','hook')-.05,ding(6),.4),(W('loser','why')-.08,thud(),.6),(W('pays','why')-.08,ding(-5),.5),(W('too','why')-.08,ding(-7),.5)]
        E+=[(W('stop','trap')-.08,thud(),.6),(g0,whoosh(.6),.6),(g0+.05,ratchet(.6),.6),(g0+.12,wah(),.3)]+[(g0+.15+i*.07,plop(i%5),.35) for i in range(7)]+[(o,whoosh(.35),.5),(o+.22,thud(),.6),(W('cheaper','trap')-.4,ding(3),.4)]
        E+=wh('study','ask')+[(s('study')+.05+i*.05,plop(i%5),.35) for i in range(7)]+[(W('one','study')-.05,ding(2),.4),(W('averaged','study')-.1,ratchet(.8),.6),(W('over','study')+.1,ding(5),.5),(W('over','study')+.12,thud(),.6)]+[(x,pop(i),.45) for i,x in enumerate(ak)]+[(x+.18,thud(),.35) for x in ak]
    if name=='stuck-price':
        t0=W('tested','trick')+.1; n=W('nickel','stuck'); L=W('like','coin')
        E+=[(.05,whoosh(.3),.4),(.35,thud(),.7),(.37,ding(-9),.5),(.72,whoosh(.4),.4),(1.12,thud(),.8),(1.14,ding(-7),.5),(W('5','hook')-.05,ding(4),.45)]
        E+=[(s('stuck')+.05,whoosh(.4),.35),(W('stuck','stuck')-.05,thud(),.5),(W('stuck','stuck'),ratchet(.4),.4),(W('most','stuck')-.4,whoosh(.4),.35),(W('most','stuck')+.3,thud(),.5),(W('most','stuck')+.33,ratchet(.4),.4),(W('one','stuck')-.08,pop(3),.4),(n-.5,whoosh(.4),.3),(n+.05,ding(3),.55),(n+.2,plop(2),.6),(n+.34,thud(),.4)]
        E+=wh('coin','trick','twist')+[(W('brand','coin')-.1,ratchet(.7),.4),(W('7.5','coin')-.05,ding(5),.5),(W('government','coin')-.05,pop(0),.45),(L-.16,whoosh(.2),.4),(L,thud(),.9),(L+.15,wah(),.35)]
        E+=[(t0+i*.2-.02,plop(i%5) if i!=5 else ding(-12),.42) for i in range(9)]+[(W('one','trick')-.06,ding(-5),.45),(W('nothing','trick')-.3,ratchet(.4),.45),(W('nothing','trick'),wah(),.3),(W('average','why')-.3,ding(2),.4)]+[(W('average','why')-.2+i*.06,tick(),.6) for i in range(9)]
        E+=[(s('twist')+.05,pop(2),.4),(W('official','twist')-.06,ding(5),.55),(W('official','twist')-.04,thud(),.5),(W('blank','twist')+.1,quack(1),.35),(W('blank','twist')+.35,quack(3),.3)]
    if name=='debt-race':
        lo=s('loop'); t0,t1,t2,t3=W('owl','race'),W('smallest','race')+.28,W('two','lead'),W('wins','math')+.05
        E+=[(.1+i*.16,pop(i),.45) for i in range(3)]+[(W('which','hook')+i*.18,pop(4-i),.4) for i in range(3)]+[(W('first','hook')-.05,ding(4),.45)]+[(t0+i*.31,ding(-8+i%3),.16) for i in range(int((t1-t0)/.31))]
        E+=wh('race','study','result','why','loop')+[(t1-.02,thud(),.6),(t1,ding(4),.5),(t2-.02,thud(),.8),(t2+.03,fan(),.5)]+[(W('look','lead')+i*.1,tick(),.6) for i in range(int((t2-W('look','lead'))/.1))]+[(s('math')+.1+i*.06,tick(),.6) for i in range(int((t3-s('math')-.1)/.06))]+[(t3,thud(),.7),(t3+.03,ding(7),.5),(t3+.3,wah(),.35)]
        E+=[(W('in','math')-.1,whoosh(.5),.35)]+[(W('in','math')+.05+i*.11,ding(-9+i%9),.15) for i in range(20)]+[(W('270','math')-.03,fan(),.55)]+[(s('study')+i*.74,plop(i%5),.45) for i in range(5)]+[(W('6000','study')-.05,ding(3),.45),(W('model','result')-.1,pop(2),.35),(W('raised','result')+.05,whoosh(1.4),.45),(W('14','result')-.03,ding(6),.55),(W('14','result')-.01,thud(),.5),(W('random','result')-.4,ratchet(.5),.45),(W('random','result')+.25,plop(1),.5)]
        E+=[(W('small','why')-.05,ding(3),.45),(W('wins','why')-.05,ding(7),.5),(s('why')+.1,ratchet(1.4),.35),(W('big','loop')-.05,plop(0),.55),(W('small','loop')-.05,pop(4),.5)]
    if name=='magic-nine':
        ps=[W('34','guess'),W('39','guess'),W('44','guess')]; w0=b['guess']['end']+.05; nw=int((s('how')-.17-w0)/.32); ch,ex,wi,n21=W('cheap','result'),W('expensive','result'),W('winner','result'),W('21','result')
        E+=[(W('lost','hook')+.12,wah(),.35),(W('lost','hook')+.1,thud(),.6)]+[(W('three','hook')+i*.22,pop(i),.45) for i in range(3)]+[(p-.04,ding(i*2),.4) for i,p in enumerate(ps)]+[(w0+i*.32+.12,tick(),.7) for i in range(nw)]+[(w0+i*.32+.12,plop(i%2),.35) for i in range(nw)]
        E+=wh('how','result','more','new','why','rule')+[(W('mailed','how')-.1+i*.13,pop(i+1),.45) for i in range(3)]+[(W('customers','how')+.05+i*.13,plop(i%5),.4) for i in range(8)]+[(W('random','how')+i*.045,tick(),.6) for i in range(9)]
        E+=[(ch-.03+i*.04,tick(),.55) for i in range(16)]+[(ex-.03+i*.04,tick(),.55) for i in range(17)]+[(W('tied','result')-.03,ding(0),.4)]+[(wi+.07+i*(n21-wi-.05)/21,ding(-12+i),.13) for i in range(21)]+[(n21-.02,fan(),.6),(n21+.05,thud(),.6)]
        E+=[(s('more')+.1+i*.27,pop(i),.4) for i in range(3)]+[(W('prices','more')-.1,ratchet(.6),.35),(W('sold','more')-.03,ding(5),.5),(W('best','new')-.45,whoosh(.8),.4),(W('brand','new')+.05,ding(7),.5),(W('new','new')+.1,ding(4),.35)]
        E+=[(s('why')+.3+i*.09,ding(-6+i%5),.16) for i in range(14)]+[(W('bargain','why')-.05,ding(7),.55),(W('bargain','why')-.02,thud(),.5),(W('up','rule')-.12,ratchet(.25),.45),(W('up','rule')-.02,ding(4),.55),(W('up','rule')+.1,quack(2),.35),(W('decide','rule')-.03,ding(7),.45)]
    return E
SONG={'grid-bot':(60,156,11,['I','I','V','V','ii','V7','I','I']),'hundred-ducks':(65,168,24,['I','vi','IV','V','I','vi','ii','V7']),'copy-the-boss':(62,184,37,['I','IV','I','V','I','IV','V7','I']),
 'mattress-money':(63,150,41,['I','vi','ii','V7','I','IV','V','I']),'best-monkey':(67,176,52,['I','I','IV','I','V','V7','I','I']),'fast-ride':(60,188,63,['I','V','vi','IV','I','V','V7','I']),'joke-coins':(66,172,77,['I','IV','V','I','ii','V','V7','I']),'seven-of-ten':(64,160,85,['I','V','I','V7','IV','I','V','I']),'snail-mail':(61,142,96,['I','IV','ii','V','I','vi','V7','I']),
 'night-shift':(62,154,108,['I','vi','IV','V','I','ii','V7','I']),'cheating-robot':(64,170,117,['I','I','ii','V7','vi','IV','V','I']),'unlucky-duck':(65,152,126,['I','IV','vi','V','IV','I','V7','I']),'safety-button':(60,178,133,['I','V','I','IV','ii','V','V7','I']),'ten-days':(67,164,142,['I','ii','V','I','IV','vi','V7','I']),
 'gold-race':(63,168,151,['I','IV','I','V','vi','ii','V7','I']),'all-at-once':(65,174,163,['I','I','IV','V','I','vi','V7','I']),'lucky-coin':(61,166,174,['I','V','vi','V','IV','I','V7','I']),'old-notes':(62,172,185,['I','vi','V','I','IV','ii','V7','I']),'stone-money':(66,158,196,['I','IV','V','I','IV','I','V7','I']),'one-more-bid':(64,180,207,['I','ii','V','I','vi','IV','V7','I']),'stuck-price':(67,160,218,['I','vi','ii','V','I','IV','V7','I']),'debt-race':(62,176,229,['I','IV','ii','V','I','vi','V7','I']),'magic-nine':(65,168,240,['I','vi','IV','V','I','ii','V7','I'])}
QUIET={'grid-bot':('account','avg'),'hundred-ducks':('nineteen','source'),'copy-the-boss':('result','double'),'mattress-money':('left','why'),'best-monkey':('why','runs'),'fast-ride':('why','boom'),'joke-coins':('lost','won'),'seven-of-ten':('result','free'),'snail-mail':('fast','ask'),'night-shift':('fee','hold'),'cheating-robot':('result','chart'),'unlucky-duck':('crash','on'),'safety-button':('ticket','test'),'ten-days':('where','fair'),'gold-race':('twist','last'),'all-at-once':('crash','rule'),'lucky-coin':('guess','why'),'old-notes':('guess','how'),'stone-money':('storm','agree'),'one-more-bid':('trap','study'),'stuck-price':('coin','trick'),'debt-race':('result','why'),'magic-nine':('more','why')} # the tune stops here, only the beat goes on
def lufs(f):
    e=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; e=e[e.rindex('Summary'):]; return float(re.search(r'I:\s+(-?[\d.]+)',e)[1]),float(re.search(r'Peak:\s+(-?[\d.]+)',e)[1])
for name in sys.argv[1:] or SONG:
    d=f'{root}/audio/{name}'; J=json.load(open(d+'/beats.json')); b={x['id']:x for x in J['beats']}; ws=json.load(open(d+'/words.json')); nz=lambda s:re.sub(r'[^a-z0-9.%]','',s.lower()).strip('.')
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
