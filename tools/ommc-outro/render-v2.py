import os,sys,subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,cv2
os.chdir(Path(__file__).parent)
W,H=1080,1920
hero=Image.open('hero.jpg').convert('RGB')
hero=hero.crop((int(hero.height*.25),0,int(hero.height*.8125),hero.height)).resize((W,H),Image.Resampling.LANCZOS)
logo=Image.open('../../assets/brand/OMMCLogo-White.png').convert('RGBA')
logo=logo.crop(logo.getbbox()).resize((832,194),Image.Resampling.LANCZOS)
y,x=np.mgrid[0:H,0:W].astype('float32')
def smooth(t):
 t=t.clip(0,1)
 return t*t*(3-2*t)
mix=.14+.84*smooth((y-50)/810)
field=np.array([15,43,34])+np.exp(-((x-70)**2+(y-550)**2)/520000)[:,:,None]*[55,58,27]+np.exp(-((x-1050)**2+(y-2080)**2)/450000)[:,:,None]*[44,54,25]
bg=np.array(hero)*(1-mix[:,:,None])+field*mix[:,:,None]
bg+=(np.random.default_rng(3).normal(0,1.6,(H,W,1)))
bg=Image.fromarray(bg.clip(0,255).astype('uint8'))
def text(s,size,index,colour):
 im=Image.new('RGBA',(1080,180))
 d=ImageDraw.Draw(im)
 d.text((5,0),s,font=ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc',size,index=index),fill=colour)
 return im.crop(im.getbbox())
shop=text('Shop online',47,5,'#d1e3b8')
url=text('optimummindmovement.com',55,2,'white')
def headline(s,style,color):
 im=Image.new('RGBA',(990,180))
 font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Georgia'+style+'.ttf',104)
 ImageDraw.Draw(im).text((22,0),s,font=font,fill=color)
 return im.crop(im.getbbox())
move=headline('Move better.','','#fffdf5')
feel=headline('Feel better.',' Italic','#d1e3b8')
def ease(i,start,n):
 return 1-(1-min(1,max(0,(i-start)/n)))**3
def frame(i):
 z=1+.06*(1-i/119)**2
 im=Image.fromarray(cv2.warpAffine(np.asarray(bg),cv2.getRotationMatrix2D((540,960),0,z),(W,H),flags=cv2.INTER_CUBIC))
 p=ease(i,12,21)
 d=ImageDraw.Draw(im)
 d.line((540-93*p,1190,540+93*p,1190),fill='#cfdfb0',width=3)
 for layer,cy,start in [(logo,665,-2),(move,925,5),(feel,1047,11),(shop,1296,17),(url,1390,20)]:
  a=ease(i,start,21)
  im.paste(layer,((W-layer.width)//2,int(cy-layer.height/2+55*(1-a))),layer.getchannel('A').point(lambda v:v*a))
 return im
frame(54).resize((450,800)).save('Preview-v2.jpg',quality=95)
if 'preview' in sys.argv: quit()
with subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','OMMC-Ending-v2.mp4'],stdin=subprocess.PIPE) as proc:
 for i in range(120): proc.stdin.write(frame(i).tobytes())
 proc.stdin.close()
 assert proc.wait()==0
