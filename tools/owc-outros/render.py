from PIL import Image,ImageFont,ImageDraw
import numpy as np, cv2, subprocess,sys
from pathlib import Path
import os
os.chdir(Path(__file__).parent)
Path("videos").mkdir(exist_ok=True)
def ease(f,start,d):
 return 1-(1-min(1,max(0,(f-start)/d)))**3
y,x=np.mgrid[0:1920,0:1080].astype('float32')
t=np.clip((y-680)/1300,0,1)
glow=np.exp(-((x-1100)**2+(y-1740)**2)/380000)
base=np.stack([27-19*t+86*glow,40-26*t,95-44*t+28*glow],axis=2).astype('uint8')
logo=Image.open('../../assets/brand/owc/logo.jpg').convert('RGB').resize((800,306),Image.Resampling.LANCZOS)
def background(f):
 b=base.copy()
 p=ease(f,0,22)
 u=np.arange(1080)/1080
 for j in range(26):
  h=1510+14*j+165*np.sin(3.9*u+.034*j+.4*p)+140*(1-p)
  cv2.polylines(b,[np.column_stack((np.arange(1080),h)).astype('int32')],False,(65,48,107),1,cv2.LINE_AA)
 h=704+62*np.sin(3.8*u+.35)+115*(1-p)*(1-u)
 for offset,c in [(12+45*u,(117,5,66)),(4+14*u,(163,17,83)),(0,(255,255,255))]:
  a=np.column_stack((np.arange(1080),h+offset))
  cv2.fillPoly(b,[np.vstack(([0,0],a,[1079,0])).astype('int32')],c,cv2.LINE_AA)
 im=Image.fromarray(b)
 q=ease(f,0,15)
 im.paste(Image.blend(Image.new('RGB',logo.size,'white'),logo,.4+.6*q),(140,round(285+44*(1-q))))
 return im
backs=[background(f) for f in range(23)]
def label(txt,size,weight=0,color='white',limit=864):
 while True:
  font=ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc',size,index=weight)
  l,t,r,b=font.getbbox(txt)
  if r-l<=limit: break
  size-=1
 im=Image.new('RGBA',(r-l+10,b-t+10))
 ImageDraw.Draw(im).text((5-l,5-t),txt,font=font,fill=color)
 return im
def render(name,phone):
 general=name=='OWC'
 cps=name=='CPS Onsite'
 title='Find a clinic' if general else name
 region='ALBERTA' if name in ['Airdrie','High River','Strathmore'] else 'CALGARY'
 if general: region='NEAR YOU'
 if cps: region='ALBERTA'
 pill=Image.new('RGBA',(670,143))
 d=ImageDraw.Draw(pill)
 d.rounded_rectangle((0,0,669,142),71,fill='white')
 num=label(phone,73,0,'#12194b',580)
 pill.alpha_composite(num,((670-num.width)//2,(143-num.height)//2))
 layers=[(label(title,116),927,2),(label(' '.join(region),34,2,'#edbed6'),1040,4),
 (label('Call for information' if cps else 'Call to book',46,5),1158,6),(pill,1285,7),
 (label('optimumwellnesscentres.com',47,5),1430,9)]
 def frame(f):
  im=backs[min(f,22)].copy()
  for layer,cy,start in layers:
   p=ease(f,start,14)
   if not p: continue
   mask=layer.getchannel('A').point(lambda v: v*p)
   im.paste(layer,((1080-layer.width)//2,round(cy-layer.height/2+52*(1-p))),mask)
  return im
 final=frame(23)
 if 'preview' in sys.argv: return final
 path='videos/OWC-'+('General' if general else name.replace(' ','-'))+'.mp4'
 print(path,flush=True)
 with subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-','-vf','tpad=stop_mode=clone:stop=96','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',path],stdin=subprocess.PIPE) as proc:
  for i in range(24): proc.stdin.write(frame(i).tobytes())
  proc.stdin.close()
  assert proc.wait()==0
 return final
sheet=Image.new('RGB',(4*278,4*488),'#ddd')
for i,line in enumerate(Path('clinics.txt').read_text().splitlines()):
 im=render(*line.rsplit(' ',1))
 sheet.paste(im.resize((270,480),Image.Resampling.LANCZOS),(4+i%4*278,4+i//4*488))
sheet.save('Overview.jpg',quality=95)
