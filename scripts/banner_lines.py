"""The animated lines of the top banner: what each hour of the day works on, drawn as SVG over the filmed river.

python scripts/banner_lines.py OUT.html      one page with every phase, wide and phone (read by banner_bake.py)
Every loop divides the 12 second film, so the baked result has no seam. Signals, code and names are illustrative.
"""
import math
import random
import sys
from pathlib import Path

NIGHT = [(12, 0), (18, 2), (34, 3), (16, 2), (10, 1), (8, 2), (30, 3), (20, 2), (18, 1), (4, 0), (26, 2), (14, 3), (22, 2), (26, 1), (30, 2), (6, 0), (24, 2), (32, 1), (22, 2), (10, 0)]  # (minutes, stage 0 wake .. 3 deep), an illustrative night
MONO = "ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace"


def text(x,y,s,size=18,fill="#fff",a="start",w=400,extra=""):
    return f'<text x="{x}" y="{y}" font-family="{MONO}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{a}" {extra}>{s}</text>'
def pathof(pts): return "M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)

RIGHT="<!--right-->" # everything after this mark is the picture on the right; the phone layout keeps only that
SHADE=dict(rainday=.35,raindusk=.4,day=.12,noon=.12,morning=.25,golden=.3,rain=.35,sunrise=.45,sunset=.45,dawn=.4,dusk=.4)
SANS="'Segoe UI',system-ui,Helvetica,Arial,sans-serif"
C="#67E8F9"
def st(x,y,t,size,fill,a="start",w=400,extra=""): size=18 if 15<=size<18 else size; return f'<text x="{x}" y="{y}" font-family="{SANS}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{a}" {extra}>{t}</text>'
def rect(x,y,w,h,f,r=6,extra=""): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" {extra}/>'
def circ(x,y,r,f,extra=""): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" {extra}/>'
def dots(d,c=C): return f'<path d="{d}" fill="none" stroke="#0b1a30" stroke-width="7" stroke-linecap="round" opacity=".28"/><path d="{d}" fill="none" stroke="{c}" stroke-width="3" stroke-dasharray="3 11" stroke-linecap="round" class="flow"/>'
def part(k,inner): return f'<g class="part" style="animation-name:p{k}">{inner}</g>'
def ok(inner): return f'<g class="ok">{inner}</g>'
def tick(x,y,c="#16A34A",k=1): return f'<path d="M{x},{y} l{5*k},{5*k} l{9*k},{-10*k}" fill="none" stroke="{c}" stroke-width="{3.2*k}" stroke-linecap="round" stroke-linejoin="round"/>'
def top(tag):
    return [f'<linearGradient id="shade{tag}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#070A1E" stop-opacity="{SHADE.get(tag,.3)}"/><stop offset="1" stop-color="#070A1E" stop-opacity="0"/></linearGradient><rect width="1600" height="220" fill="url(#shade{tag})"/>']
EX,EY,EW,EH=430,38,326,156; NX,NY=846,116; X,Y,W,H=980,26,556,214
def wire(x=317,y=446): return dots(f"M{x},{y} C{x+13},330 330,150 {EX},{EY+EH/2}")
def panel(title,fill="#0f172a",ink="#94A3B8"): return rect(EX,EY,EW,EH,fill,10,'fill-opacity=".95" stroke="#fff" stroke-opacity=".22"')+(text(EX+16,EY+25,title,17,ink) if title else "")
COL=dict(k="#A5B4FC",f="#7DD3FC",s="#FCD34D",p="#F9A8D4",t="#E2E8F0")
def code(tag,title,lines):
    o=panel(title)
    for k,l in enumerate(lines):
        y=EY+54+k*27; n=sum(len(t) for t,_ in l)
        o+=f'<clipPath id="t{tag}{k}"><rect x="{EX+16}" y="{y-20}" width="{n*11+4}" height="28" class="type" style="animation-name:ty{k}"/></clipPath><text x="{EX+16}" y="{y}" font-family="{MONO}" font-size="19" xml:space="preserve" clip-path="url(#t{tag}{k})">'+''.join(f'<tspan fill="{COL[c]}">{t}</tspan>' for t,c in l)+'</text>'
    return o
def node(a,b): return dots(f"M{EX+EW},{NY} H{NX-20}")+dots(f"M{NX+20},{NY} H{X-8}")+circ(NX,NY,22,C,'opacity=".3" class="pulse"')+circ(NX,NY,11,"#fff")+circ(NX,NY,7,"#0891B2")+text(NX+2,NY-40,a,21,"#fff","middle",600,'class="sh"')+text(NX+2,NY+54,b,21,"#fff","middle",600,'class="sh"')
def browser(title,fill="#F8FAFC"): return RIGHT+rect(X+4,Y+7,W,H,"#04101f",11,'opacity=".28"')+rect(X,Y,W,H,fill,11)+f'<path d="M{X},{Y+32} V{Y+11} a11,11 0 0 1 11,-11 H{X+W-11} a11,11 0 0 1 11,11 V{Y+32} Z" fill="#E2E8F0"/>'+''.join(circ(X+20+i*17,Y+16,5,c) for i,c in enumerate(("#F87171","#FBBF24","#34D399")))+rect(X+84,Y+6,300,20,"#fff",10)+st(X+98,Y+21,title,15,"#475569")
def pill(x,y,w,t,c): return rect(x,y,w,24,c,12)+st(x+w/2,y+17,t,15,"#fff","middle",700)
def face(x,y,k,shirt,skin="#A9714B",hair="#1c1512"):
    return f'<g transform="translate({x},{y}) scale({k})"><path d="M-34,58 C-34,30 -16,26 0,26 C16,26 34,30 34,58 Z" fill="{shirt}"/><rect x="-9" y="12" width="18" height="20" fill="{skin}"/><ellipse cx="0" cy="0" rx="20" ry="25" fill="{skin}"/><path d="M-22,-2 C-24,-34 24,-34 22,-2 C18,-14 8,-17 0,-16 C-8,-17 -18,-14 -22,-2 Z" fill="{hair}"/><circle cx="-7.5" cy="1" r="2.4" fill="#1c1512"/><circle cx="7.5" cy="1" r="2.4" fill="#1c1512"/><path d="M-7,12 Q0,17 7,12" fill="none" stroke="#5b2f1c" stroke-width="2.4" stroke-linecap="round"/></g>'


def sleep(tag):
    P=360; r=random.Random(4)
    # one tile of each signal; it repeats seamlessly while it scrolls
    mo=[]; 
    for i in range(181):
        x=i*2; env=.10+.95*math.exp(-((x-95)/16)**2)+.6*math.exp(-((x-262)/10)**2)
        mo.append((x,0 if i in(0,180) else 17*env*r.uniform(-1,1)))
    hr=[]
    for i in range(361):
        q=(i%45)/45; v=math.exp(-((q-.22)/.085)**2)+.38*math.exp(-((q-.5)/.09)**2); hr.append((i,12-29*v))
    wx,wy=274,465; x0,x1=430,760; y1,y2=70,152
    b=top(tag)
    b.append(f'<linearGradient id="f{tag}" x1="{x0}" x2="{x1}" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".12" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>'
             f'<mask id="m{tag}" maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="560"><rect x="{x0}" width="{x1-x0}" height="230" fill="url(#f{tag})"/></mask>')
    for y,c,pts,name,bend in ((y1,"#FBBF24",mo,"movement",0),(y2,"#F472B6",hr,"heart rate",26)):
        lead=f"M{wx},{wy} C{wx+40+bend},{wy-120} {x0-120+bend},{y+40} {x0+14},{y}"
        b.append(f'<path d="{lead}" fill="none" stroke="{c}" stroke-width="7" opacity=".16"/><path d="{lead}" fill="none" stroke="{c}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3 11" class="flow"/>')
        d=pathof(pts); d2=pathof([(x+P,v) for x,v in pts]); d3=pathof([(x-P,v) for x,v in pts])
        g=''.join(f'<path d="{k}" fill="none" stroke="{c}" stroke-width="{w}" opacity="{o}" stroke-linejoin="round"/>' for k in (d3,d,d2) for w,o in ((7,.17),(2.2,1)))
        b.append(f'<g mask="url(#m{tag})"><g transform="translate({x0},{y})"><g class="scroll">{g}</g></g></g>'+text(x0+18,y-27,name,21,c,extra='class="sh"'))
    # both streams meet, then become stages
    nx,ny=834,111
    b.append(''.join(f'<path d="M{x1-6},{y} C{x1+36},{y} {nx-50},{ny} {nx-12},{ny}" fill="none" stroke="{c}" stroke-width="2.2" stroke-dasharray="3 11" stroke-linecap="round" class="flow"/>' for y,c in((y1,"#FBBF24"),(y2,"#F472B6"))))
    b.append(f'<circle cx="{nx}" cy="{ny}" r="20" fill="#67E8F9" opacity=".18" class="pulse"/><circle cx="{nx}" cy="{ny}" r="8" fill="#67E8F9"/>'+text(nx,ny-34,"TCSeq-Net",22,"#67E8F9","middle",600,'class="sh"'))
    gx,gw,gy,gh=980,556,40,102; tot=sum(m for m,_ in NIGHT); x=gx; pts=[]; bars=[]
    cols=["#FDE68A","#F472B6","#A5B4FC","#A9AEFF"]
    for m,s in NIGHT:
        xe=x+m*gw/tot; y=gy+s*gh/3; pts+=[(x,y),(xe,y)]; bars.append((x,xe,y,s)); x=xe
    b.append(f'<path d="M{nx+12},{ny} H{gx-88}" stroke="#67E8F9" stroke-width="2.2" stroke-dasharray="3 11" stroke-linecap="round" class="flow"/>')
    b.append(RIGHT)
    for s,n in enumerate(("Wake","REM","Light","Deep")):
        y=gy+s*gh/3; b.append(text(gx-14,y+7,n,21,cols[s],"end",600,'class="sh"')+f'<line x1="{gx}" x2="{gx+gw}" y1="{y}" y2="{y}" stroke="#fff" opacity=".13"/>')
    b.append(f'<clipPath id="c{tag}"><rect x="{gx-10}" y="0" width="{gw+20}" height="230" class="reveal"/></clipPath><g clip-path="url(#c{tag})"><path d="{pathof(pts)}" fill="none" stroke="#E9E5FF" stroke-width="1.6" opacity=".75"/>')
    for a,e,y,s in bars: b.append(f'<g stroke="{cols[s]}" stroke-linecap="round"><path d="M{a+2:.1f},{y} H{e-2:.1f}" stroke-width="13" opacity=".2"/><path d="M{a+2:.1f},{y} H{e-2:.1f}" stroke-width="5"/></g>')
    b.append(f'</g><g class="head"><line x1="{gx}" x2="{gx}" y1="{gy-14}" y2="{gy+gh+14}" stroke="#67E8F9" stroke-width="2"/><circle cx="{gx}" cy="{gy+gh+14}" r="4" fill="#67E8F9"/></g>')
    b.append(text(gx,gy+gh+42,"23:00",18,"#D5DAE6",extra='class="sh"')+text(gx+gw,gy+gh+42,"07:00",18,"#D5DAE6","end",extra='class="sh"')+text(gx+gw/2,gy+gh+42,"example night",18,"#D5DAE6","middle",extra='class="sh"'))
    b.append(f'<circle cx="{wx}" cy="{wy}" r="16" fill="none" stroke="#67E8F9" stroke-width="2" class="ping"/>')
    return b


def day(tag):
    b=top(tag)
    # laptop -> code editor
    ex,ey,ew,eh=430,38,326,156
    b.append(dots(f"M317,446 C330,330 330,150 {ex},{ey+eh/2}","#67E8F9"))
    b.append(f'<rect x="{ex}" y="{ey}" width="{ew}" height="{eh}" rx="10" fill="#0f172a" fill-opacity=".95" stroke="#fff" stroke-opacity=".22"/>'+text(ex+16,ey+25,"api.py",17,"#94A3B8"))
    code=[[("@app","#F9A8D4"),(".post(","#E2E8F0"),('"/upload"',"#FCD34D"),(")","#E2E8F0")],[("def ","#A5B4FC"),("upload","#7DD3FC"),("(file):","#E2E8F0")],[("  rows = ","#E2E8F0"),("validate","#7DD3FC"),("(file)","#E2E8F0")],[("  return ","#A5B4FC"),("report","#7DD3FC"),("(rows)","#E2E8F0")]]
    for k,l in enumerate(code):
        y=ey+54+k*27; n=sum(len(t) for t,_ in l)
        b.append(f'<clipPath id="t{tag}{k}"><rect x="{ex+16}" y="{y-20}" width="{n*11+4}" height="28" class="type" style="--a:{k*6}%;animation-name:ty{k}"/></clipPath><text x="{ex+16}" y="{y}" font-family="{MONO}" font-size="20" xml:space="preserve" clip-path="url(#t{tag}{k})">'+''.join(f'<tspan fill="{c}">{t}</tspan>' for t,c in l)+'</text>')
    # branch files leave the boat and join the code
    nx,ny=846,116
    for k,(n,c) in enumerate((("xlsx","#15803D"),("csv","#B45309"),("xlsx","#15803D"))):
        b.append(f'<g class="file" style="animation-delay:{k*.8:.1f}s"><g transform="rotate({(-7,5,-3)[k]})"><path d="M-21,-26 H11 L21,-16 V26 H-21 Z" fill="#fff" stroke="#0b1a30" stroke-opacity=".3"/><path d="M11,-26 V-16 H21" fill="#cbd5e1"/><path d="M-13,-9 H13 M-13,-1 H13 M-13,7 H5" stroke="#94A3B8" stroke-width="2.5"/><rect x="-21" y="12" width="42" height="14" fill="{c}"/>{st(0,23.5,n,12,"#fff","middle",700)}</g></g>')
    b.append(text(806,268,"branch files",21,"#fff",w=600,extra='class="sh lab"'))
    b.append(dots(f"M{ex+ew},{ny} H{nx-20}","#67E8F9")+dots(f"M{nx+20},{ny} H972","#67E8F9"))
    b.append(f'<circle cx="{nx}" cy="{ny}" r="22" fill="#67E8F9" opacity=".3" class="pulse"/><circle cx="{nx}" cy="{ny}" r="11" fill="#fff"/><circle cx="{nx}" cy="{ny}" r="7" fill="#0891B2"/>'+text(nx+4,ny-40,"FastAPI",22,"#fff","middle",600,'class="sh"')+text(nx+4,ny+54,"PostgreSQL",22,"#fff","middle",600,'class="sh"'))
    # the website builds itself: wireframe first, then content
    b.append(RIGHT)
    x,y,w,h=980,26,556,214
    b.append(f'<rect x="{x+4}" y="{y+7}" width="{w}" height="{h}" rx="11" fill="#04101f" opacity=".28"/><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11" fill="#F8FAFC"/><path d="M{x},{y+32} V{y+11} a11,11 0 0 1 11,-11 H{x+w-11} a11,11 0 0 1 11,11 V{y+32} Z" fill="#E2E8F0"/>'
             +''.join(f'<circle cx="{x+20+i*17}" cy="{y+16}" r="5" fill="{c}"/>' for i,c in enumerate(("#F87171","#FBBF24","#34D399")))+f'<rect x="{x+84}" y="{y+6}" width="300" height="20" rx="10" fill="#fff"/>'+st(x+98,y+22,"MIS Platform",15,"#475569"))
    cx,cy=x+98,y+46
    blocks=[(x+12,cy,72,h-58)]+[(cx+i*150,cy,138,44) for i in range(3)]+[(cx,cy+56,252,h-114),(cx+264,cy+56,174,h-114)]
    b.append('<g class="wire" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="6 5">'+''.join(f'<rect x="{a}" y="{c}" width="{d}" height="{e}" rx="6"/><path d="M{a},{c} L{a+d},{c+e} M{a+d},{c} L{a},{c+e}" opacity=".35"/>' for a,c,d,e in blocks)+'</g>')
    def part(k,inner): return f'<g class="part" style="animation-name:p{k}">{inner}</g>'
    a,c,d,e=blocks[0]; b.append(part(0,f'<rect x="{a}" y="{c}" width="{d}" height="{e}" rx="6" fill="#134E4A"/>'+''.join(f'<rect x="{a+10}" y="{c+14+i*24}" width="{(50,38,46,34,42)[i]}" height="9" rx="4" fill="#fff" opacity="{1 if i==0 else .45}"/>' for i in range(5))))
    for i,(t,col) in enumerate((("Sales","#0D9488"),("Stock","#D97706"),("Alerts","#DB2777"))):
        a,c,d,e=blocks[1+i]; b.append(part(1+i,f'<rect x="{a}" y="{c}" width="{d}" height="{e}" rx="6" fill="#fff" stroke="#E2E8F0"/><rect x="{a}" y="{c}" width="5" height="{e}" rx="2" fill="{col}"/>'+st(a+16,c+19,t,15,"#334155",w=600)+f'<rect x="{a+16}" y="{c+28}" width="{(88,62,40)[i]}" height="7" rx="3" fill="{col}"/>'))
    a,c,d,e=blocks[4]; hs=(38,52,45,64,57,74,86)
    b.append(part(4,f'<rect x="{a}" y="{c}" width="{d}" height="{e}" rx="6" fill="#fff" stroke="#E2E8F0"/>'+''.join(f'<rect x="{a+16+i*33}" y="{c+e-8-v*.98:.0f}" width="21" height="{v*.98:.0f}" rx="3" fill="{"#0D9488" if i==6 else "#5EEAD4"}" class="bar"/>' for i,v in enumerate(hs))))
    a,c,d,e=blocks[5]
    b.append(part(5,f'<rect x="{a}" y="{c}" width="{d}" height="{e}" rx="6" fill="#fff" stroke="#E2E8F0"/>'+''.join(f'<path d="M{a+14},{c+13+i*20} l5,5 l9,-10" fill="none" stroke="#16A34A" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'+st(a+38,c+19+i*20,f"Branch {i+1}",15,"#334155") for i in range(3))))
    a2=a+d/2; b.append(f'<g class="ok"><rect x="{a+12}" y="{c+e-30}" width="{d-24}" height="24" rx="12" fill="#16A34A"/>{st(a2,c+e-12,"Approved",15,"#fff","middle",700)}</g>')
    return b


def dawn(tag):
    b=top(tag); wx,wy=314,404
    b+=[dots(f"M{wx},{wy} C{wx+20},300 340,150 {EX},{EY+EH/2}"),circ(wx,wy,16,"none",f'stroke="{C}" stroke-width="2" class="ping"'),panel("one night, example")]
    tot=sum(m for m,_ in NIGHT); x=EX+22; pts=[]
    for m,s in NIGHT:
        e=x+m*(EW-44)/tot; y=EY+50+s*27; pts+=[(x,y),(e,y)]; x=e
    b.append(f'<path d="{pathof(pts)}" pathLength="1" fill="none" stroke="#C4B5FD" stroke-width="3" class="draw"/>'+node("How sure?","evidential head"))
    r=random.Random(5); n=40; low=set(sorted(range(n),key=lambda i:r.random())[:12]); g=""; f=""
    for i in range(n):
        x=X+18+(i%20)*26; y=Y+52+(i//20)*42
        g+=rect(x,y,20,32,"#312E81" if i in low else ("#818CF8","#A5B4FC","#F472B6","#67E8F9")[(i//6)%4],4)
        if i in low: f+=f'<g>{rect(x,y,20,32,"#FBBF24",4)}{st(x+10,y+23,"?",20,"#422006","middle",700)}</g>'
    b.append(RIGHT+rect(X,Y,W,H,"#0f172a",11,'fill-opacity=".93" stroke="#fff" stroke-opacity=".2"')+text(X+18,Y+30,"30-second epochs",18,"#CBD5E1")+g+part(1,f)+part(4,st(X+18,Y+172,"Least certain 30% set aside",21,"#FDE68A",w=600))+ok(st(X+18,Y+200,"66.6% accuracy on the rest",21,"#86EFAC",w=700)))
    return b
def sunrise(tag):
    b=top(tag)
    b+=[wire(),code(tag,"valley.js",[[("import ","k"),("* ","t"),("as ","k"),("THREE","f")],[("scene","t"),(".add(","t"),("terrain","f"),(")","t")],[("scene","t"),(".add(","t"),("river","f"),(", ","t"),("palms","f"),(")","t")],[("light","t"),(".follow(","t"),("dhakaTime","s"),(")","t")]]),node("Three.js","in browser")]
    x,y,w,h=X,Y+32,W,H-32; hill=lambda base,a,s:[(x+i*w/40,base-a*(.55+.45*math.sin(i*.33+s)+.25*math.sin(i*.9+s*2))) for i in range(41)]
    b.append(browser("chyon23.github.io","#0b1220")+f'<clipPath id="v{tag}"><path d="M{x},{y} H{x+w} V{y+h-11} a11,11 0 0 1 -11,11 H{x+11} a11,11 0 0 1 -11,-11 Z"/></clipPath><g clip-path="url(#v{tag})">')
    mesh="".join(f'<path d="{pathof(hill(y+70+k*17,30-k*3,1+k*.35))}"/>' for k in range(7))+"".join(f'<path d="M{x+i*w/20},{y+44} L{x+w/2+(i-10)*62},{y+h}"/>' for i in range(21))
    b.append(f'<g class="wire" fill="none" stroke="{C}" stroke-width="1.5" opacity=".8">{mesh}</g>')
    b.append(part(0,f'<linearGradient id="s{tag}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7DB4DE"/><stop offset="1" stop-color="#FCE3C0"/></linearGradient>{rect(x,y,w,h,f"url(#s{tag})",0)}{circ(x+410,y+50,20,"#FFF3C4")}'))
    b.append(part(1,f'<path d="{pathof(hill(y+92,44,1))} V{y+h} H{x} Z" fill="#7C93AE"/><path d="{pathof(hill(y+112,30,2.6))} V{y+h} H{x} Z" fill="#4F7A62"/>'))
    b.append(part(2,f'<path d="M{x},{y+122} H{x+w} V{y+h} H{x} Z" fill="#3E86A8"/>'+"".join(f'<path d="M{x+30+i*83},{y+136+(i*19)%38} h{38+i%3*14}" stroke="#D6F0F5" stroke-width="2.5" opacity=".7"/>' for i in range(6))))
    palm=lambda px,py,k: f'<g transform="translate({px},{py}) scale({k})"><path d="M0,0 Q5,-30 1,-60" stroke="#4A3423" stroke-width="6" fill="none"/>'+"".join(f'<path d="M1,-60 Q{dx/2},{-60+dy-16} {dx},{-60+dy+8} Q{dx/2},{-60+dy-2} 1,-60" fill="#2F6B3C"/>' for dx,dy in((-34,4),(34,4),(-26,-14),(28,-14),(-16,18),(18,18)))+'</g>'
    b.append(part(3,palm(x+66,y+130,1.15)+palm(x+110,y+126,.8)+palm(x+500,y+130,1)))
    b.append(part(4,f'<g transform="translate({x+290},{y+150})"><path d="M-62,-10 Q0,24 66,-14 Q40,20 0,20 Q-42,20 -62,-10 Z" fill="#3B2417"/><path d="M0,4 V-66" stroke="#3B2417" stroke-width="3"/><path d="M4,-64 Q46,-40 40,-10 H4 Z" fill="#C2452F"/></g>')+'</g>')
    return b
def morning(tag):
    b=top(tag); fx,fy=EX+88,EY+86
    b+=[wire(),panel("",fill="#1f2937"),rect(EX+10,EY+10,156,EH-20,"#CBD5E1",7),face(fx,fy-4,1.12,"#0D9488"),
        f'<g class="scan"><rect x="{EX+34}" y="{EY+30}" width="108" height="3" fill="{C}"/></g>',
        f'<g class="pulsebox" fill="none" stroke="{C}" stroke-width="4" stroke-linecap="round"><path d="M{fx-44},{fy-30} v-20 h20 M{fx+44},{fy-30} v-20 h-20 M{fx-44},{fy+30} v20 h20 M{fx+44},{fy+30} v20 h-20"/></g>',
        text(EX+182,EY+36,"camera",18,"#94A3B8")]
    r=random.Random(3); b.append(''.join(rect(EX+182+(i%6)*21,EY+54+(i//6)*21,16,16,C,3,f'opacity="{r.uniform(.15,1):.2f}" class="blink" style="animation-delay:-{r.uniform(0,3):.1f}s"') for i in range(18))+text(EX+182,EY+138,"embedding",18,"#94A3B8")+node("InsightFace","pgvector match")+browser("Attendance"))
    skins=("#A9714B","#8A5A3E","#C68B62","#9C6644"); 
    for i in range(4):
        cx=X+16+(i%2)*266; cy=Y+46+(i//2)*82
        b.append(part(i,rect(cx,cy,256,72,"#fff",8,'stroke="#E2E8F0"')+f'<clipPath id="a{tag}{i}"><circle cx="{cx+38}" cy="{cy+36}" r="26"/></clipPath>{circ(cx+38,cy+36,26,"#E2E8F0")}<g clip-path="url(#a{tag}{i})">{face(cx+38,cy+34,.72,("#0D9488","#D97706","#7C3AED","#DB2777")[i],skins[i])}</g>'+st(cx+76,cy+30,f"Employee {i+1}",18,"#1E293B",w=600)+tick(cx+78,cy+50)+st(cx+100,cy+56,"Checked in",16,"#15803D",w=600)))
    return b
def noon(tag):
    b=top(tag); cx,cy=EX+82,EY+EH/2
    b+=[wire(),panel(""),circ(cx,cy,56,"#F8FAFC"),"".join(f'<path d="M{cx+48*math.sin(i*math.pi/6):.1f},{cy-48*math.cos(i*math.pi/6):.1f} L{cx+41*math.sin(i*math.pi/6):.1f},{cy-41*math.cos(i*math.pi/6):.1f}" stroke="#475569" stroke-width="3"/>' for i in range(12)),
        f'<path d="M{cx},{cy} V{cy-28}" stroke="#1E293B" stroke-width="6" stroke-linecap="round" class="hour" style="transform-origin:{cx}px {cy}px"/><path d="M{cx},{cy} V{cy-40}" stroke="#DB2777" stroke-width="4" stroke-linecap="round" class="minute" style="transform-origin:{cx}px {cy}px"/>',circ(cx,cy,5,"#1E293B"),
        st(EX+158,EY+62,"Daily cut-off",24,"#F8FAFC",w=700),st(EX+158,EY+92,"every branch,",19,"#CBD5E1"),st(EX+158,EY+116,"every day",19,"#CBD5E1"),node("Reminder","missing branch"),browser("Status board")]
    for i,(s,c) in enumerate((("On time","#16A34A"),("On time","#16A34A"),("Late","#D97706"),("On time","#16A34A"),("Missing","#DC2626"))):
        x=X+14+i*106; row=lambda s,c: rect(x,Y+46,100,104,"#fff",8,f'stroke="{c}" stroke-width="2"')+f'<path d="M{x+27},{Y+84} L{x+50},{Y+64} L{x+73},{Y+84} V{Y+106} H{x+27} Z" fill="{c}" opacity=".85"/><rect x="{x+43}" y="{Y+90}" width="14" height="16" fill="#fff"/>'+st(x+50,Y+136,s,17,c,"middle",700)
        b.append(part(min(i,4),row(s,c))); 
        if i==4: b.append(ok(row("Received","#16A34A")))
    b.append(part(4,st(X+16,Y+190,"4/5 submitted",24,"#1E293B",w=700)+rect(X+200,Y+174,336,18,"#E2E8F0",9)+rect(X+200,Y+174,269,18,"#D97706",9))+ok(rect(X+12,Y+166,180,34,"#F8FAFC",0)+st(X+16,Y+190,"5/5 submitted",24,"#15803D",w=700)+rect(X+200,Y+174,336,18,"#16A34A",9)))
    return b
def golden(tag):
    b=top(tag)
    b+=[wire(),panel(""),rect(EX+14,EY+14,108,128,"#CBD5E1",7),face(EX+68,EY+72,1,"#64748B"),rect(EX+140,EY+14,108,128,"#CBD5E1",7),face(EX+194,EY+72,1,"#7C3AED"),
        f'<path d="M{EX+264},{EY+58} q11,-12 22,0 t22,0 M{EX+264},{EY+78} q11,-12 22,0 t22,0" stroke="#FBBF24" stroke-width="5" fill="none" stroke-linecap="round"/>',st(EX+286,EY+116,"close?",17,"#FDE68A","middle",600),node("HR review","human check"),browser("ERP sync")]
    b.append(rect(X+16,Y+46,214,152,"#fff",8,'stroke="#E2E8F0"')+st(X+30,Y+72,"Review queue",18,"#334155",w=600)+rect(X+312,Y+46,228,152,"#fff",8,'stroke="#E2E8F0"')+st(X+326,Y+72,"Company ERP",18,"#334155",w=600))
    for i in range(3):
        y=Y+84+i*37
        b.append(rect(X+28,y,190,30,"#FEF3C7",6)+circ(X+46,y+15,9,"#D97706")+st(X+64,y+21,f"Match {i+1}",16,"#78350F")+part(i,rect(X+28,y,190,30,"#DCFCE7",6)+tick(X+40,y+15)+st(X+64,y+21,"Approved",16,"#15803D",w=600))+part(i+2,rect(X+324,y,204,30,"#E0F2FE",6)+tick(X+336,y+15,"#0369A1")+st(X+360,y+21,"Attendance saved",16,"#075985")))
        b.append(f'<g class="hop" style="animation-delay:{i*.7:.1f}s">{rect(X+236,y+3,40,24,"#0EA5E9",5)}</g>')
    return b
def sunset(tag):
    b=top(tag)
    b+=[wire(),panel(""),rect(EX+16,EY+14,120,128,"#fff",5),st(EX+28,EY+38,"Report",18,"#1E293B",w=700),''.join(rect(EX+28+i*20,EY+100-v,13,v,"#0D9488",2) for i,v in enumerate((22,34,28,46,52))),rect(EX+28,EY+110,96,6,"#CBD5E1",3),rect(EX+28,EY+122,66,6,"#CBD5E1",3),
        st(EX+156,EY+48,"Approver",22,"#F8FAFC",w=700),''.join(part(i//2,rect(EX+156+i*25,EY+66,21,32,"#1E293B",5,'stroke="#67E8F9"')+circ(EX+166.5+i*25,EY+82,4.5,C)) for i in range(6)),st(EX+156,EY+126,"one-time code",18,"#94A3B8"),node("Approved","all logged"),browser("Audit log")]
    for i,(a,t) in enumerate((("Upload","branch"),("Checked","platform"),("Reviewed","MIS"),("Approved","approver"))):
        x=X+18+i*134
        if i: b.append(part(i,f'<g fill="none" stroke="#0891B2" stroke-width="5"><rect x="{x-26}" y="{Y+92}" width="20" height="13" rx="6"/><rect x="{x-14}" y="{Y+92}" width="20" height="13" rx="6"/></g>'))
        b.append(part(i,rect(x,Y+52,112,92,"#DCFCE7" if i==3 else "#fff",9,f'stroke="{"#16A34A" if i==3 else "#94A3B8"}" stroke-width="2"')+st(x+56,Y+80,a,18,"#1E293B","middle",700)+st(x+56,Y+102,t,15,"#64748B","middle")+''.join(rect(x+16+k*14,Y+116,10,14,("#0891B2","#7C3AED","#DB2777","#D97706")[(k*3+i)%4],2) for k in range(6))))
    b.append(ok(tick(X+22,Y+178,k=1.5)+st(X+52,Y+186,"Chain intact: any edit would show",21,"#15803D",w=700)))
    return b
def mini(tag,sky,inner): 
    x,y,w,h=X,Y+32,W,H-32
    return browser("github.com/chyon23","#0d1117")+f'<clipPath id="v{tag}"><rect x="{x+14}" y="{y+12}" width="{w-28}" height="{h-24}" rx="9"/></clipPath><g clip-path="url(#v{tag})">{sky}{inner}</g>'
def land(x,y): return f'<path d="M{x},{y+106} L{x+90},{y+72} L{x+170},{y+102} L{x+280},{y+60} L{x+390},{y+100} L{x+470},{y+78} L{x+W},{y+104} V{y+190} H{x} Z" fill="#1F2A4D" opacity=".75"/><path d="M{x},{y+124} H{x+W} V{y+190} H{x} Z" fill="#23456B"/><path d="M{x+60},{y+142} h70 M{x+230},{y+152} h90 M{x+410},{y+140} h60" stroke="#fff" stroke-width="2.5" opacity=".4"/>'
def dusk(tag):
    b=top(tag); x,y=X,Y+32
    b+=[wire(),code(tag,"sky.yml",[[("every ","k"),("15 min","s"),(":","t")],[("  time ","t"),("= ","t"),("dhaka.now","f"),("()","t")],[("  draw","f"),("(sky, city, moon)","t")],[("  git push","p")]]),node("GitHub Actions","Python")]
    sky=''.join(f'<g class="sky" style="animation-name:sk{i}">{rect(x,y,W,190,c,0)}</g>' for i,c in enumerate(("#6FB3E0","#F0906A","#141A45")))
    arc=f'M{x+50},{y+118} Q{x+W/2},{y-62} {x+W-50},{y+118}'
    b.append(mini(tag,sky,f'<path d="{arc}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 8" opacity=".6"/>'+f'<g class="sun" style="offset-path:path(\'{arc}\')">{circ(0,0,17,"#FFE08A")}</g>'+f'<g class="stars">{"".join(circ(x+40+(i*97)%480,y+22+(i*37)%60,1.8+i%2,"#fff") for i in range(16))}{circ(x+420,y+44,15,"#F1F5F9")}{circ(x+413,y+40,13,"#141A45")}</g>'+land(x,y)))
    return b
def nightfall(tag):
    b=sleep(tag)
    # keep only the two live signals (shade, mask, 2 x line and scroll); the network replaces the graph
    b=[s.replace("M274,465 C314,345","M296,440 C320,340").replace("M274,465 C340,345","M296,440 C346,340") for s in b[:6]]
    names=(("CNN","per signal"),("Attention","across both"),("GRU +","Transformer"),("Evidence","head"))
    for y,c in((70,"#FBBF24"),(152,"#F472B6")): b.append(dots(f"M754,{y} H806",c)+rect(810,y-27,92,54,"#0f172a",9,f'stroke="{c}" stroke-width="2.5" fill-opacity=".92"')+st(856,y+7,"CNN",21,"#fff","middle",700)+dots(f"M904,{y} C930,{y} 920,111 948,111",c))
    for i,(a,t) in enumerate(names[1:]):
        x=950+i*142; b.append(rect(x,72,122,78,"#0f172a",9,f'stroke="{C}" stroke-width="2.5" fill-opacity=".92"')+st(x+61,107,a,20,"#fff","middle",700)+st(x+61,132,t,17,"#CBD5E1","middle")+(dots(f"M{x+122},111 H{x+142}")))
    cols=["#FDE68A","#F472B6","#A5B4FC","#818CF8"]
    for i,(n,v) in enumerate((("Wake",.3),("REM",.45),("Light",1),("Deep",.4))): b.append(text(1382,66+i*34,n,20,cols[i],w=600,extra='class="sh"')+rect(1450,53+i*34,90,14,"#fff",7,'opacity=".16"')+f'<rect x="1450" y="{53+i*34}" width="90" height="14" rx="7" fill="{cols[i]}" class="prob" style="--v:{v};animation-delay:-{i*.9}s"/>')
    b.append(circ(297,438,16,"none",f'stroke="{C}" stroke-width="2" class="ping"'))
    return b
def evening(tag):
    b=top(tag); 
    b+=[wire(),panel("a law nobody can see")]
    for i,(n,c) in enumerate((("Jump","#F59E0B"),("Heavy","#EF4444"),("Everyone","#3B82F6"))):
        x=EX+14+i*102; cx=x+47
        icon=(f'<path d="M{cx},{EY+94} V{EY+62} M{cx-12},{EY+74} L{cx},{EY+60} L{cx+12},{EY+74}" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',f'<path d="M{cx-19},{EY+96} L{cx-12},{EY+72} H{cx+12} L{cx+19},{EY+96} Z" fill="#fff"/><circle cx="{cx}" cy="{EY+66}" r="7" fill="none" stroke="#fff" stroke-width="4"/>',''.join(circ(cx+d,EY+70,7,"#fff")+f'<path d="M{cx+d-10},{EY+96} a10,14 0 0 1 20,0 Z" fill="#fff"/>' for d in(-19,0,19)))[i]
        b.append(part(0,"").replace("p0",f"q{i}").replace("></g>",f">{rect(x,EY+40,94,102,c,10)}{icon}{st(cx,EY+126,n,18,'#fff','middle',700)}</g>"))
    b+=[node("WebSocket","one room, live"),browser("Hidden Laws","#7CC7EE")]
    x,y,w,h=X,Y+32,W,H-32; r=random.Random(2); cs=("#3B82F6","#F59E0B","#EF4444","#22C55E","#A855F7","#14B8A6")
    b.append(f'<clipPath id="v{tag}"><path d="M{x},{y} H{x+w} V{y+h-11} a11,11 0 0 1 -11,11 H{x+11} a11,11 0 0 1 -11,-11 Z"/></clipPath><g clip-path="url(#v{tag})">{rect(x,y+18,w,58,"#F1E4D3",0)}'+''.join(f'<ellipse cx="{x+12+(i%28)*20+(i//28)*9}" cy="{y+32+(i//28)*17}" rx="6" ry="8" fill="{r.choice(cs)}"/>' for i in range(84))+rect(x,y+76,w,120,"#6CCB7B",0)+''.join(f'<path d="M{x-60+i*110},{y+190} L{x+70+i*76},{y+76} h38 L{x-5+i*110},{y+190} Z" fill="#84DB90"/>' for i in range(7)))
    b.append(''.join(rect(x+400-k*0,y+104-k*22,80,24,c,4) for k,c in enumerate(("#FBC04C","#F5894A","#E8504F","#6A5AE0")))+f'<path d="M{x+150},{y+158} l26,-7 l-5,16 Z" fill="#F2645A"/><ellipse cx="{x+336}" cy="{y+164}" rx="24" ry="8" fill="#2DD4CF" stroke="#fff" stroke-width="2"/><ellipse cx="{x+440}" cy="{y+72-44+2}" rx="0" ry="0"/>')
    def blob(bx,by,c,cls): return f'<ellipse cx="{bx}" cy="{by+3}" rx="24" ry="6" fill="#0b3d1c" opacity=".25"/><g class="{cls}"><ellipse cx="{bx-9}" cy="{by}" rx="7" ry="4" fill="#F2645A"/><ellipse cx="{bx+9}" cy="{by}" rx="7" ry="4" fill="#F2645A"/><path d="M{bx-22},{by-20} C{bx-22},{by-62} {bx+22},{by-62} {bx+22},{by-20} C{bx+22},{by+3} {bx-22},{by+3} {bx-22},{by-20} Z" fill="{c}"/><circle cx="{bx-7}" cy="{by-34}" r="5.5" fill="#fff"/><circle cx="{bx+8}" cy="{by-34}" r="5.5" fill="#fff"/><circle cx="{bx-6}" cy="{by-33}" r="2.6" fill="#111"/><circle cx="{bx+9}" cy="{by-33}" r="2.6" fill="#111"/></g>'
    b.append(blob(x+72,y+160,"#3B82F6","jump")+blob(x+232,y+150,"#F59E0B","squash")+blob(x+306,y+134,"#A855F7","squash")+f'<ellipse cx="{x+120}" cy="{y+146}" rx="9" ry="12" fill="#FFF7E6"/>'+f'<g class="boom">{rect(x+126,y+20,250,38,"#EF4444",19)}{st(x+251,y+46,"Everyone is heavy!",22,"#fff","middle",700)}</g></g>')
    return b
def rain(tag):
    b=top(tag); x,y=X,Y+32
    b+=[wire(),code(tag,"weather, Dhaka",[[("GET ","k"),("open-meteo","s")],[("cloud ","t"),("= ","t"),("heavy","f")],[("rain  ","t"),("= ","t"),("True","p")],[("draw","f"),("(clouds, rain)","t")]]),node("Open-Meteo","GitHub Actions")]
    cloud=lambda cx,cy,k,c: f'<g transform="translate({cx},{cy}) scale({k})" fill="{c}"><circle cx="-34" r="24"/><circle cx="0" cy="-14" r="32"/><circle cx="36" cy="-2" r="25"/><rect x="-56" y="-2" width="116" height="26" rx="13"/></g>'
    r=random.Random(8)
    drops=''.join(f'<path d="M{x+20+r.random()*520:.0f},{y+44+r.random()*100:.0f} l-5,20" class="drop" style="animation-delay:-{r.random():.2f}s"/>' for _ in range(46))
    b.append(mini(tag,rect(x,y,W,190,"#7FB2D6",0)+circ(x+430,y+48,20,"#FFE08A"),land(x,y)+part(0,rect(x,y,W,190,"#56687E",0)+land(x,y))+part(1,cloud(x+130,y+44,.95,"#94A3B8"))+part(2,cloud(x+300,y+36,1.1,"#CBD5E1"))+part(3,cloud(x+450,y+46,.95,"#A9B6C6"))+part(4,f'<g stroke="#D6ECFA" stroke-width="2.6" stroke-linecap="round">{drops}</g>')))
    return b
def sleeping(tag,cut=False):
    b=sleep(tag)
    if cut: # the night is nearly over: the graph stands at the present minute, not looping
        now=980+556*410/480
        b=[t.replace('class="reveal"','style="transform-box:fill-box;transform-origin:left;transform:scaleX(.858)"').replace('<g class="head">',f'<g transform="translate({now-980:.0f},0)">') for t in b]
        b.append(text(now,184,"now",18,C,"middle",700,'class="sh"'))
    return [t.replace('fill="#818CF8"','fill="#A9AEFF"') for t in b]


WEB=r"""@keyframes ty0{0%,2%{transform:scaleX(0)}9%,95%{transform:scaleX(1)}100%{transform:scaleX(0)}}@keyframes ty1{0%,10%{transform:scaleX(0)}17%,95%{transform:scaleX(1)}100%{transform:scaleX(0)}}@keyframes ty2{0%,18%{transform:scaleX(0)}25%,95%{transform:scaleX(1)}100%{transform:scaleX(0)}}@keyframes ty3{0%,26%{transform:scaleX(0)}33%,95%{transform:scaleX(1)}100%{transform:scaleX(0)}}@keyframes p0{0%,36%{opacity:0;transform:translateY(10px)}41%,95%{opacity:1;transform:none}100%{opacity:0}}@keyframes p1{0%,41%{opacity:0;transform:translateY(10px)}46%,95%{opacity:1;transform:none}100%{opacity:0}}@keyframes p2{0%,46%{opacity:0;transform:translateY(10px)}51%,95%{opacity:1;transform:none}100%{opacity:0}}@keyframes p3{0%,51%{opacity:0;transform:translateY(10px)}56%,95%{opacity:1;transform:none}100%{opacity:0}}@keyframes p4{0%,56%{opacity:0;transform:translateY(10px)}61%,95%{opacity:1;transform:none}100%{opacity:0}}@keyframes p5{0%,61%{opacity:0;transform:translateY(10px)}66%,95%{opacity:1;transform:none}100%{opacity:0}}.type{transform-box:fill-box;transform-origin:left;animation:ty0 12s steps(24) infinite}.part{animation:p0 12s ease-out infinite}
.wire{opacity:0;animation:wi 12s linear infinite}@keyframes wi{0%,14%{opacity:0}22%,60%{opacity:1}72%,100%{opacity:0}}
.ok{transform-box:fill-box;transform-origin:center;animation:ok 12s ease-out infinite}@keyframes ok{0%,72%{opacity:0;transform:scale(.6)}76%,95%{opacity:1;transform:none}100%{opacity:0}}
.file{opacity:0;animation:fi 12s ease-in-out infinite backwards}@keyframes fi{0%,6%{transform:translate(724px,330px) scale(.4);opacity:0}12%{transform:translate(735px,262px);opacity:1}24%{transform:translate(800px,200px);opacity:1}33%,100%{transform:translate(846px,116px) scale(.15);opacity:0}}
.lab{animation:la 12s linear infinite}@keyframes la{0%,7%{opacity:0}12%,28%{opacity:1}35%,100%{opacity:0}}
"""
css=WEB+"""*{box-sizing:border-box}body{margin:0;background:#0d1117;color:#e6edf3;font:16px/1.55 'Segoe UI',system-ui,sans-serif;padding:28px 16px 60px}main{max-width:1100px;margin:auto}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:36px 0 4px}p{margin:0 0 12px;color:#aab4c0;max-width:70ch}.b{position:relative;border-radius:14px;overflow:hidden;aspect-ratio:1600/560;background:#070A1E}.b img,.b svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.sh{paint-order:stroke;stroke:#070A1E;stroke-opacity:.55;stroke-width:4px;stroke-linejoin:round}
.flow{animation:fl 1s linear infinite}@keyframes fl{to{stroke-dashoffset:-14}}
.scroll{animation:sc 12s linear infinite}@keyframes sc{to{transform:translateX(360px)}}
.pulse,.ping{transform-box:fill-box;transform-origin:center}.pulse{animation:pu 1.5s ease-in-out infinite alternate}@keyframes pu{to{transform:scale(1.5)}}
.ping{animation:pi 2s ease-out infinite}@keyframes pi{from{transform:scale(.3);opacity:1}to{transform:scale(1.7);opacity:0}}
.reveal{transform:scaleX(1);transform-box:fill-box;transform-origin:left;animation:re 12s linear infinite}@keyframes re{0%{transform:scaleX(0)}70%,100%{transform:scaleX(1)}}
.head{animation:he 12s linear infinite;transform:translateX(556px)}@keyframes he{0%{transform:translateX(0);opacity:1}70%{transform:translateX(556px);opacity:1}76%,100%{transform:translateX(556px);opacity:0}}
.d{transform:translate(var(--x),var(--y));animation:dd 12s cubic-bezier(.5,0,.3,1) infinite}@keyframes dd{0%{transform:translate(var(--sx),var(--sy));opacity:0}8%{opacity:.95}28%{transform:translate(calc(var(--sx) + 40px),calc(var(--sy) - 8px));opacity:.95}45%{transform:translate(var(--mx),var(--my))}62%{transform:translate(var(--x),var(--y));opacity:1}90%{transform:translate(var(--x),var(--y));opacity:1}100%{transform:translate(var(--x),var(--y));opacity:0}}
.draw{stroke-dasharray:1;animation:dr 12s linear infinite}@keyframes dr{0%,45%{stroke-dashoffset:1}68%,100%{stroke-dashoffset:0}}
.chart{animation:ch 12s linear infinite}@keyframes ch{0%,60%{opacity:0}75%,92%{opacity:1}100%{opacity:0}}
.cell{animation:ce 10s ease-in-out infinite}@keyframes ce{0%{transform:translate(-30px,0);opacity:0}15%{opacity:.95}60%{transform:translate(60px,-10px);opacity:.95}85%,100%{transform:translate(150px,-34px);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.head{opacity:0}}"""
KF="".join(f"@keyframes q{i}{{0%,{4+i*8}%{{opacity:0;transform:scale(.8)}}{9+i*8}%,95%{{opacity:1;transform:none}}100%{{opacity:0}}}}" for i in range(3))
css+=KF+""".part{transform-box:fill-box;transform-origin:center}
.scan{animation:sn 3s ease-in-out infinite alternate}@keyframes sn{to{transform:translateY(98px)}}.blink{animation:bk 1.5s ease-in-out infinite alternate}@keyframes bk{to{opacity:.2}}
.hour{animation:ho 12s linear infinite}@keyframes ho{0%{transform:rotate(270deg)}72%,100%{transform:rotate(360deg)}}.minute{animation:mi 12s linear infinite}@keyframes mi{0%{transform:rotate(0)}72%,100%{transform:rotate(1080deg)}}
.hop{opacity:0;animation:hp 12s ease-in-out infinite backwards}@keyframes hp{0%,42%{opacity:0;transform:none}45%{opacity:1}52%{opacity:1;transform:translateX(32px)}54%,100%{opacity:0;transform:translateX(36px)}}
.sky{opacity:0;animation:sk0 12s linear infinite}@keyframes sk0{0%,100%{opacity:1}}@keyframes sk1{0%,30%{opacity:0}48%,90%{opacity:1}94%,100%{opacity:0}}@keyframes sk2{0%,58%{opacity:0}74%,94%{opacity:1}100%{opacity:0}}
.sun{offset-rotate:0deg;animation:su 12s linear infinite}@keyframes su{0%{offset-distance:0%}66%,100%{offset-distance:100%}}.stars{animation:sa 12s linear infinite}@keyframes sa{0%,64%{opacity:0}78%,94%{opacity:1}100%{opacity:0}}
.prob{transform-box:fill-box;transform-origin:left;transform:scaleX(var(--v));animation:pr 3s ease-in-out infinite alternate}@keyframes pr{from{transform:scaleX(calc(var(--v)*.35))}to{transform:scaleX(var(--v))}}
.jump,.squash,.boom{transform-box:fill-box;transform-origin:bottom}.jump{animation:jm 12s ease-in-out infinite}@keyframes jm{0%,34%{transform:none}37%{transform:scale(1.1,.88)}42%{transform:translateY(-52px)}48%,52%{transform:none}55%,88%{transform:scale(1.35,.62)}92%,100%{transform:none}}
.squash{animation:sq 12s ease-in-out infinite}@keyframes sq{0%,52%{transform:none}55%,88%{transform:scale(1.35,.62)}92%,100%{transform:none}}.boom{animation:bo 12s ease-out infinite}@keyframes bo{0%,53%{opacity:0;transform:scale(.7)}56%,88%{opacity:1;transform:none}92%,100%{opacity:0}}
.drop{animation:dp .75s linear infinite}@keyframes dp{from{transform:translate(4px,-22px)}to{transform:translate(-4px,26px)}}
.draw{animation:dw 12s linear infinite}@keyframes dw{0%,3%{stroke-dashoffset:1}28%,95%{stroke-dashoffset:0}100%{stroke-dashoffset:1}}
nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin:14px 0 0}nav a{color:#8ab4f8;text-decoration:none;padding:6px 0}nav a:hover{text-decoration:underline}h2{scroll-margin-top:12px}"""

# ---- phone: the picture on the right fills the sky, the person stays below it (760 x 560, cut from x = 40)
def nightfall_phone():
    amber, pink = "#FBBF24", "#F472B6"
    box = lambda x, y, w, a, c: rect(x, y, w, 62, "#0f172a", 10, f'stroke="{c}" stroke-width="3" fill-opacity=".94"') + st(x + w / 2, y + 40, a, 27, "#fff", "middle", 700)
    b = [rect(16, 98, 728, 268, "#0b1020", 14, 'opacity=".55"'), box(32, 112, 176, "Movement", amber), box(32, 188, 176, "Heart rate", pink),
         dots("M212,143 C240,143 240,181 262,181", amber), dots("M212,219 C240,219 240,181 262,181", pink), box(266, 150, 166, "Attention", C), dots("M436,181 H456"),
         box(460, 150, 268, "GRU + Transformer", C)]
    for i, (n, v, c) in enumerate((("Wake", .3, "#FDE68A"), ("REM", .45, "#F472B6"), ("Light", 1, "#A5B4FC"), ("Deep", .4, "#A9AEFF"))):
        x = 32 + i * 176
        b.append(text(x, 302, n, 27, c, w=700) + rect(x, 318, 160, 18, "#fff", 9, 'opacity=".18"') + f'<rect x="{x}" y="318" width="160" height="18" rx="9" fill="{c}" class="prob" style="--v:{v};animation-delay:-{i * .9}s"/>')
    return "".join(b)


def phone(name):
    shade = '<linearGradient id="ps" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#070A1E" stop-opacity=".55"/><stop offset="1" stop-color="#070A1E" stop-opacity="0"/></linearGradient><rect width="760" height="150" fill="url(#ps)"/>'
    asleep = PHASES[name] is sleeping
    if asleep:
        wires = dots("M232,465 C246,420 200,380 200,342", "#FBBF24") + dots("M236,465 C262,420 290,380 290,342", "#F472B6")
    else:
        wires = dots("M274,404 V380") if name == "dawn" else dots("M277,446 V380")
    if name == "nightfall":
        return shade + wires + nightfall_phone()
    body = "".join(draw(name, "p" + name))
    defs, right = body.split(RIGHT)
    if asleep:
        k, panel_ = 1.085, rect(16, 98, 728, 240, "#0b1020", 14, 'opacity=".6"')
        return shade + wires + panel_ + f'<g transform="translate({28 - 892 * k:.1f},{122 - 26 * k:.1f}) scale({k})">{right}</g>'
    k = 1.275
    return shade + wires + f'<g transform="translate({24 - X * k:.1f},{102 - Y * k:.1f}) scale({k})">{right}</g>'


PHASES = dict(predawn=sleeping, dawn=dawn, sunrise=sunrise, morning=morning, day=day, noon=noon, golden=golden, sunset=sunset, dusk=dusk,
              nightfall=nightfall, evening=evening, night=sleeping, rainday=rain, raindusk=rain, rainnight=rain, rainsleep=sleeping)


def draw(name, tag):
    return sleeping(tag, name == "predawn") if PHASES[name] is sleeping else PHASES[name](tag)


if __name__ == "__main__":
    page = "".join(f'<svg id="{n}" viewBox="0 0 1600 560" width="1600" height="560">{"".join(draw(n, n)).replace(RIGHT, "")}</svg>'
                   f'<svg id="phone-{n}" viewBox="0 0 760 560" width="1064" height="784">{phone(n)}</svg>' for n in PHASES)
    Path(sys.argv[1]).write_text(f'<!doctype html><meta charset="utf-8"><style>{css}\nbody{{margin:0;padding:0;background:transparent}}svg{{display:none}}svg.on{{display:block}}</style>{page}', encoding="utf-8")
