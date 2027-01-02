import numpy as np,wave
sr=48000;D=12.5;a=np.zeros(int(sr*D));R=np.random.default_rng(4)
def put(t,x,g=1):
    i=int(t*sr);n=min(len(x),len(a)-i)
    if n>0:a[i:i+n]+=x[:n]*g
def sq(f,d,k=9,duty=.5):
    t=np.arange(int(sr*d))/sr;return np.where((t*f)%1<duty,1.,-1.)*np.exp(-t*k)
def thud(f,d=.16):
    t=np.arange(int(sr*d))/sr;return np.sin(2*np.pi*f*t*np.exp(-t*7))*np.exp(-t*26)+R.normal(0,.25,len(t))*np.exp(-t*90)
# quest marker, speech blips per caption, falling pots, lift, reward
for i,f in enumerate((659,988)):put(.05+i*.09,sq(f,.25,12,.25),.13)
for t,s in((.35,"This man needs 12,150 puddings."),(1.95,"So he bought them."),(4.25,"All of them."),(6.65,"Not for the pudding."),(8.25,"For the label.")):
    for i,c in enumerate(s):
        if c.isalnum() and i%2==0:put(t+i*.042,sq(150+R.integers(0,5)*9,.05,30,.35),.10)
for i in range(150):
    t=2.4+3.6*R.random()**.75;put(t,thud(R.uniform(90,240)),R.uniform(.05,.17))
put(5.95,thud(58,.5),.6)
for i in range(16):put(8.3+i*.075,sq(1200,.012,60),.05)
for i,f in enumerate((523,659,784,1047,1319)):put(10.2+i*.085,sq(f,.5,6,.25),.12)
for f in(523,784,1319):put(10.68,sq(f,1.4,2.6,.25),.055)
# low hum of the fridge under everything, cut dead when the reward lands
t=np.arange(len(a))/sr;a+=.018*np.sin(2*np.pi*100*t)*(t<10.2)+.01*np.sin(2*np.pi*200*t)*(t<10.2)
a=np.tanh(a*1.3);a*=.8/abs(a).max();w=wave.open('snd.wav','wb');w.setparams((1,2,sr,0,'NONE',''));w.writeframes((a*32767).astype('<i2').tobytes())
