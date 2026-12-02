from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math

OUT = Path(__file__).parent
OUT.mkdir(parents=True, exist_ok=True)
NAVY = '#102344'; BLUE = '#1678ee'; CYAN = '#49d7e8'; GOLD = '#ffd447'; CORAL = '#ff553f'; WHITE = '#f7fbff'; DARK = '#07152c'
FONT_BOLD = r'C:\Windows\Fonts\arialbd.ttf'
FONT_REG = r'C:\Windows\Fonts\arial.ttf'

def font(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)

def rounded(draw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def star_points(cx, cy, r1, r2, n=5):
    return [(cx + (r1 if i%2==0 else r2)*math.cos(-math.pi/2+i*math.pi/n), cy + (r1 if i%2==0 else r2)*math.sin(-math.pi/2+i*math.pi/n)) for i in range(2*n)]

def car(draw, x, y, s=1.0, body=CORAL, detail=True):
    # chunky, original side-view cartoon racer, with oversized wheels and bright quiz badge
    def P(points): return [(int(x+a*s), int(y+b*s)) for a,b in points]
    draw.ellipse((x+15*s,y+92*s,x+250*s,y+136*s), fill='#09182d')
    draw.polygon(P([(18,84),(31,57),(74,48),(105,15),(180,12),(213,43),(242,51),(253,73),(249,94),(20,94)]), fill=body)
    draw.line(P([(31,57),(74,48),(105,15),(180,12),(213,43),(242,51)]), fill=WHITE, width=max(2,int(5*s)), joint='curve')
    draw.polygon(P([(89,47),(112,22),(143,22),(143,47)]), fill='#b9f2ff')
    draw.polygon(P([(151,22),(176,23),(198,47),(151,47)]), fill='#b9f2ff')
    draw.line(P([(147,20),(147,82)]), fill=NAVY, width=max(2,int(5*s)))
    for wx in (64,204):
        draw.ellipse((x+(wx-24)*s,y+75*s,x+(wx+24)*s,y+123*s), fill=NAVY)
        draw.ellipse((x+(wx-14)*s,y+85*s,x+(wx+14)*s,y+113*s), fill=GOLD)
        draw.ellipse((x+(wx-6)*s,y+93*s,x+(wx+6)*s,y+105*s), fill=WHITE)
    draw.polygon(P([(18,67),(0,63),(0,72),(20,78)]), fill=CYAN)
    draw.polygon(P([(243,57),(260,50),(257,64),(248,68)]), fill=GOLD)
    if detail:
        # white question-mark roundel on the door
        draw.ellipse((int(x+157*s),int(y+55*s),int(x+187*s),int(y+85*s)), fill=WHITE)
        draw.text((x+164*s,y+53*s),'?',font=font(max(15,int(23*s))),fill=BLUE,stroke_width=0)

def icon(size, transparent=True):
    scale=3; S=512*scale
    im=Image.new('RGBA',(S,S),(0,0,0,0) if transparent else NAVY)
    d=ImageDraw.Draw(im)
    d.ellipse((24*scale,24*scale,488*scale,488*scale),fill=BLUE,outline=WHITE,width=9*scale)
    # finish flag flying above car
    d.line((367*scale,87*scale,367*scale,177*scale),fill=WHITE,width=7*scale)
    for r in range(3):
        for c in range(4):
            col=WHITE if (r+c)%2==0 else NAVY
            d.rectangle((367*scale+c*17*scale,87*scale+r*14*scale,384*scale+c*17*scale,101*scale+r*14*scale),fill=col)
    # quiz sparkle
    d.polygon(star_points(130*scale,142*scale,27*scale,12*scale),fill=GOLD,outline=NAVY)
    car(d,45*scale,197*scale,4.41,body=CORAL)
    # motion stripes
    for j,w in enumerate((42,31,20)):
        d.rounded_rectangle((32*scale,(365+j*16)*scale,(32+w)*scale,(372+j*16)*scale),radius=4*scale,fill=CYAN)
    im=im.resize((size,size),Image.Resampling.LANCZOS)
    return im

def gradient(size, top, bottom):
    w,h=size; im=Image.new('RGB',size); p=im.load()
    a=tuple(int(top[i:i+2],16) for i in (1,3,5)); b=tuple(int(bottom[i:i+2],16) for i in (1,3,5))
    for y in range(h):
        t=y/max(1,h-1); col=tuple(round(a[k]*(1-t)+b[k]*t) for k in range(3))
        for x in range(w): p[x,y]=col
    return im.convert('RGBA')

def banner(size, title=True, tv_listing=False):
    w,h=size; im=gradient(size,'#0b2047','#125ab4'); d=ImageDraw.Draw(im,'RGBA')
    # stylized racetrack ribbon and floating answer cards
    d.polygon([(0,h*.96),(w*.27,h*.86),(w*.64,h*.92),(w,h*.78),(w,h),(0,h)],fill=(5,18,42,160))
    d.line([(0,h*.96),(w*.27,h*.86),(w*.64,h*.92),(w,h*.78)],fill=(73,215,232,125),width=max(3,h//65))
    for i,col in enumerate((CORAL,GOLD,CYAN)):
        px=int(w*(.69+i*.085)); py=int(h*(.18+(i%2)*.14))
        rounded(d,(px,py,px+int(w*.075),py+int(h*.14)),max(7,h//55),col)
        d.text((px+int(w*.021),py+int(h*.009)),['A','B','C'][i],font=font(max(16,int(h*.07))),fill=NAVY)
    car_scale = min(h / 180 * .5, w / 260 * (.22 if tv_listing else .32))
    car(d, int(w * (.61 if tv_listing else .65)), int(h * .46), car_scale, body=CORAL)
    if title:
        title_x = int(w * (.17 if tv_listing else .055))
        d.text((title_x,int(h*(.25 if tv_listing else .18))),'QUIZ',font=font(int(h*.26)),fill=WHITE,stroke_width=max(1,h//170),stroke_fill=NAVY)
        d.text((title_x,int(h*(.48 if tv_listing else .44))),'CRUISERS',font=font(int(h*(.14 if tv_listing else .21))),fill=GOLD,stroke_width=max(1,h//180),stroke_fill=NAVY)
    return im

# Tablet listing app icons, transparent foreground PNGs.
for s in (512,114):
    icon(s,True).save(OUT/f'icon-quiz-cruisers-{s}-transparent.png')

# Amazon listing promo image and Fire TV store creatives.
banner((1024,500)).convert('RGB').save(OUT/'promo-1024x500.png',quality=96)
banner((1280,720),tv_listing=True).convert('RGB').save(OUT/'tv-icon-1280x720.png',quality=96)
banner((1920,1080),title=False).convert('RGB').save(OUT/'tv-background-1920x1080.png',quality=96)
banner((320,180)).convert('RGB').save(OUT/'tv-banner-320x180.png',quality=96)

# Native launcher resources. Keep names and directory convention aligned with native/android.
res=OUT.parent/'android'/'app'/'src'/'main'/'res'
for directory in ('drawable-nodpi','mipmap-mdpi','mipmap-hdpi','mipmap-xhdpi','mipmap-xxhdpi','mipmap-xxxhdpi'):
    (res/directory).mkdir(parents=True,exist_ok=True)
foreground = Image.new('RGBA', (512, 512))
foreground.alpha_composite(icon(332), (90, 90))
foreground.save(res / 'drawable-nodpi' / 'ic_launcher_foreground.png')
Image.new('RGBA',(432,432),'#1678ee').save(res/'drawable-nodpi'/'ic_launcher_background.png')
banner((320,180)).convert('RGB').save(res/'drawable-nodpi'/'tv_banner.png')
for density,n in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    for name,rounding in [('ic_launcher.png',False),('ic_launcher_round.png',True)]:
        im=icon(n,False).convert('RGBA')
        if rounding:
            mask=Image.new('L',(n,n),0); ImageDraw.Draw(mask).ellipse((0,0,n-1,n-1),fill=255); im.putalpha(mask)
        im.save(res/f'mipmap-{density}'/name)
print(f'Generated Quiz Cruisers listing art in {OUT} and launcher resources in {res}')
