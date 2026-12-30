"""Checks a finished film for dark, frozen or one-frame glitches, and its loudness: python tools/check.py ../videos/<film>.mp4"""
import json,subprocess,sys,numpy as np
f=sys.argv[1]; r=lambda *a:subprocess.run(a,capture_output=True)
v=json.loads(r('ffprobe','-v','error','-show_streams','-show_format','-of','json',f).stdout); s=v['streams'][0]
x=np.frombuffer(r('ffmpeg','-v','error','-i',f,'-vf','fps=12,scale=108:192','-f','rawvideo','-pix_fmt','gray','-').stdout,np.uint8).reshape(-1,192,108).astype(np.float32)
st=np.abs(np.diff(x,axis=0)).mean((1,2)); sk=np.abs(x[2:]-x[:-2]).mean((1,2)); e=r('ffmpeg','-hide_banner','-i',f,'-af','ebur128=peak=true','-f','null','-').stderr.decode(); e=e[e.rindex('Summary'):]
print(s['width'],s['height'],s['r_frame_rate'],v['format']['duration'],'s',round(int(v['format']['size'])/1e6,1),'MB',len(x),'drawn frames;',e.split('I:')[1].split()[0],'LUFS peak',e.split('Peak:')[1].split()[0])
print('dark',int((x.mean((1,2))<16).sum()),'still',int((st<.02).sum()),'glitch',[int(i)+1 for i in np.flatnonzero((st[:-1]>8)&(st[1:]>8)&(sk<.35*np.minimum(st[:-1],st[1:])))],'cuts',[round((int(i)+1)/12,1) for i in np.flatnonzero(st>16)])
