import json, base64, io, os, zipfile
from PIL import Image
from channels_data import CHANNELS, YOUTUBE_FORA, CATEGORIAS
BASE=os.path.dirname(os.path.abspath(__file__))
assert len(CHANNELS)==89, len(CHANNELS)
assert len(YOUTUBE_FORA)==19
# M3U
lines=["#EXTM3U"]
for n,slug,name,cat,desc,url in CHANNELS:
    lines.append(f'#EXTINF:-1 tvg-id="{slug}" tvg-chno="{n}" group-title="{CATEGORIAS[cat]}",{name}')
    lines.append(url)
open(os.path.join(BASE,"sinth-cast.m3u"),"w",encoding="utf-8").write("\n".join(lines)+"\n")
# channels.json
data=[{"number":n,"slug":s,"name":nm,"category":c,"categoryLabel":CATEGORIAS[c],"description":d,"streamUrl":u} for n,s,nm,c,d,u in CHANNELS]
for p in [os.path.join(BASE,"channels.json"), os.path.join(BASE,"roku/data/channels.json")]:
    json.dump(data,open(p,"w",encoding="utf-8"),ensure_ascii=False,indent=1)
# Logo crops faithful
src=Image.open("/home/hatch/workspace/user/files/108376_10_1zwu.png").convert("RGB")
symbol=src.crop((333,359,746,775))  # 413x416
lockup=src.crop((333,359,746,1020))
def on_bg(img,W,H,bg,invert=False):
    canvas=Image.new("RGB",(W,H),bg)
    im=img.copy()
    if invert:
        # black logo on white -> white on black, preserving shape
        im=Image.eval(im, lambda v:255-v)
    im.thumbnail((int(W*0.72),int(H*0.82)),Image.LANCZOS)
    canvas.paste(im,((W-im.width)//2,(H-im.height)//2))
    return canvas
os.makedirs(os.path.join(BASE,"roku/images"),exist_ok=True)
on_bg(symbol,540,405,(0,0,0),True).save(os.path.join(BASE,"roku/images/icon_focus_hd.png"))
on_bg(symbol,290,218,(0,0,0),True).save(os.path.join(BASE,"roku/images/icon_side_hd.png"))
on_bg(lockup,1920,1080,(255,255,255)).save(os.path.join(BASE,"roku/images/splash_hd.png"))
on_bg(lockup,1280,720,(255,255,255)).save(os.path.join(BASE,"roku/images/splash_sd.png"))
symbol.save(os.path.join(BASE,"roku/images/logo_symbol.png"))
# base64 for preview (symbol white-on-transparent-ish: use lockup small)
buf=io.BytesIO(); lockup.resize((206,330),Image.LANCZOS).save(buf,format="PNG")
logo_b64=base64.b64encode(buf.getvalue()).decode()
buf=io.BytesIO(); symbol.resize((206,207),Image.LANCZOS).save(buf,format="PNG")
sym_b64=base64.b64encode(buf.getvalue()).decode()
print("m3u channels",len(CHANNELS),"logo",len(logo_b64))
open(os.path.join(BASE,"_logo_b64.txt"),"w").write(logo_b64)
open(os.path.join(BASE,"_sym_b64.txt"),"w").write(sym_b64)
