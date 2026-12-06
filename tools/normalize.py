import sys,subprocess,re,os,glob,shutil,tempfile
SKIP={'breeze','stream'}
TARGET={'whisper':-31,'bubble':-31,'drag':-31,'flutter':-31,'splash':-31,'seeds':-31,'chime-soft':-28,'clouds':-28,'chime-transition':-27,'stroke-melody':-27,'settle':-29,'hop':-31,'ripple':-28}
DEF=-26
def mean(f):
    o=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','volumedetect','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.search(r"mean_volume: ([-\d.]+)",o).group(1)),float(re.search(r"max_volume: ([-\d.]+)",o).group(1))
for d in sys.argv[1:]:
    for f in sorted(glob.glob(d+'/sfx/*.mp3')):
        n=os.path.basename(f)[:-4]
        if n in SKIP: continue
        t=TARGET.get(n,DEF)
        for it in range(3):
            m,p=mean(f); g=t-m
            if abs(g)<0.4 and p<=-2.5: break
            tmp=f+'.tmp.mp3'
            subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-af',f'volume={g:.2f}dB,alimiter=limit=0.708:attack=3:release=60:level=disabled','-c:a','libmp3lame','-q:a','2',tmp],check=True)
            os.replace(tmp,f)
        m,p=mean(f);print(f"{f:42} mean {m:6.1f} peak {p:5.1f}")
