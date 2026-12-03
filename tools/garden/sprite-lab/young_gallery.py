"""Write offline progress and review pages for young garden sprites."""
import html
import json
import os
import tempfile
from pathlib import Path

SOIL = {"meadow": "#8a5a34", "wetland": "#4a5244", "hills": "#b9822f", "woodland": "#3a2c1f", "rocky": "#7f8690", "sandy": "#c9915a", "fall": "#b9822f", "natural": "#8a5a34", "snow": "#7f8690"}


def _atomic(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def _img(src, width):
    return '<img src="{}" width="{}" height="{}" alt="" loading="lazy">'.format(html.escape(src, quote=True), width, width)


def _hex(src, size, soil):
    art_size = {38: 30, 103: 82}[size]
    return '<span class="hex" style="--soil:{};--hex-width:{}px;--hex-height:{}px">{}</span>'.format(soil, size, round(size * 2 / 3), _img(src, art_size))


def write_gallery(out, groups, failures, elapsed, final=False):
    """Atomically write live progress and, when final, the pickable index.

    Candidate and mature paths are relative to out. Each group has axis,
    species, mature and candidates[{variant,file,occupancy,seed}].
    """
    out = Path(out)
    review_path = out / "terra-picks.json"
    terra_picks = json.loads(review_path.read_text(encoding="utf-8")) if final and review_path.is_file() else {}
    cards = []
    for group in groups if final else []:
        group_key = group["axis"] + "/" + group["species"]
        recommended = terra_picks.get(group_key, [])
        rank = {variant: index for index, variant in enumerate(recommended)}
        candidates = sorted(group["candidates"], key=lambda candidate: rank.get(candidate["variant"], len(rank)))
        soil = SOIL.get(group["axis"], "#8a5a34")
        cards.append('<article data-group="{}"><h2>{} · {}</h2><div class="mature"><div class="panel">{}</div><div class="tiles">{} {}</div><b>Shipped mature</b></div><div class="choices">{}</div></article>'.format(
            html.escape(group_key, quote=True), html.escape(group["axis"]), html.escape(group["species"]), _img(group["mature"], 128), _hex(group["mature"], 38, soil), _hex(group["mature"], 103, soil),
            "".join('<label class="choice"><input type="checkbox" data-group="{}" value="{}"{}><span>v{}{}</span><div class="panel">{}</div><div class="tiles">{} {}</div><small>{:.3f} · seed {}</small></label>'.format(
                html.escape(group_key, quote=True), c["variant"], " checked" if c["variant"] in rank else "",
                c["variant"], f" ? Terra {rank[c['variant']] + 1}" if c["variant"] in rank else "", _img(c["file"], 128), _hex(c["file"], 38, soil), _hex(c["file"], 103, soil), c["occupancy"], c["seed"]
            ) for c in candidates)))
    fail_html = "".join("<li>{}</li>".format(html.escape(str(x))) for x in failures)
    progress_cards = []
    for group in reversed(groups):
        soil = SOIL.get(group["axis"], "#8a5a34")
        options = "".join('<div class="candidate">{}{}<b>v{}</b><small>occupancy {:.3f} · seed {}</small></div>'.format(
            _img(c["file"], 128), _hex(c["file"], 103, soil), c["variant"], c["occupancy"], c["seed"]) for c in group["candidates"])
        progress_cards.append('<article><h2>{} · {}</h2><div class="pair">{}{}<span>shipped</span></div><div class="candidates">{}</div></article>'.format(
            html.escape(group["axis"]), html.escape(group["species"]), _img(group["mature"], 128), _hex(group["mature"], 103, soil), options))
    image_count = sum(len(group["candidates"]) for group in groups)
    complete = len(groups) == 148 and not failures
    status = '<a href="index.html">Open the young plant picker</a>' if complete else "Refreshes every minute."
    refresh = "" if complete else "setTimeout(() => location.reload(), 60000);"
    progress = '''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Young sprite progress</title>
<style>body{font:16px system-ui;background:#f3f5ed;color:#26352b;margin:20px}header{position:sticky;top:0;background:#f3f5edee;padding:12px;z-index:2}article{background:white;border-radius:12px;padding:14px;margin:14px 0;display:flex;align-items:center;gap:20px;flex-wrap:wrap}h2{width:180px;font-size:18px}img{object-fit:contain;border:0;image-rendering:pixelated}.pair,.candidate{display:flex;flex-direction:column;align-items:center;gap:5px}.candidates{display:flex;gap:10px;flex-wrap:wrap}small{color:#536156}.hex{position:relative;display:inline-flex;width:var(--hex-width);height:var(--hex-width);justify-content:center;align-items:flex-end}.hex::before{content:"";position:absolute;bottom:0;width:100%;height:var(--hex-height);background:var(--soil);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}.hex img{position:relative;bottom:calc(var(--hex-height) / 2 - 3px)}.panel img{background:transparent}</style>
<header><b>Young sprites: __G__/148 groups · __I__/1184 candidates</b><div id="meta"></div><div>__STATUS__</div></header><ul>__FAIL__</ul><main>__PROGRESS__</main><script>
const elapsed=__ELAPSED__,completed=__COMPLETED__,failures=__FAILURES__;const rate=elapsed/Math.max(completed,1);document.getElementById('meta').textContent='Elapsed '+Math.floor(elapsed/60)+'m · ETA '+Math.ceil(rate*(148-completed)/60)+'m · failures '+failures;__REFRESH__
</script>'''.replace("__G__", str(len(groups))).replace("__I__", str(image_count)).replace("__FAIL__", fail_html).replace("__PROGRESS__", "".join(progress_cards)).replace("__ELAPSED__", str(float(elapsed))).replace("__COMPLETED__", str(len(groups))).replace("__FAILURES__", str(len(failures))).replace("__STATUS__", status).replace("__REFRESH__", refresh)
    _atomic(out / "progress.html", progress)
    if not final:
        return
    picker_groups = [
        {"axis": group["axis"], "species": group["species"],
         "candidates": [{key: candidate[key] for key in ("variant", "file", "occupancy", "seed")}
                        for candidate in group["candidates"]]}
        for group in groups
    ]
    payload = json.dumps(picker_groups, ensure_ascii=False).replace("</", "<\\/")
    defaults = json.dumps(terra_picks, ensure_ascii=False).replace("</", "<\\/")
    picker_script = '''const groups=__DATA__,defaults=__DEFAULTS__;const key='garden-young-picks-v2';
let saved={};
try{
  const current=localStorage.getItem(key);
  const previous=JSON.parse(localStorage.getItem('garden-young-picks-v1')||'{}');
  saved=current===null?Object.fromEntries(Object.entries(previous).filter(([,picks])=>picks.length)):JSON.parse(current);
}catch{}
function groupKey(g){return g.axis+'/'+g.species}
function inputs(k,checked){return document.querySelectorAll('input[data-group="'+k+'"]'+(checked?':checked':''))}
function picksFor(k){return saved[k] ?? defaults[k] ?? []}
function apply(){groups.forEach(g=>inputs(groupKey(g),false).forEach(x=>x.checked=picksFor(groupKey(g)).includes(+x.value)))}
function save(){try{localStorage.setItem(key,JSON.stringify(saved))}catch{}update()}
function update(){let ready=0;groups.forEach(g=>{if(picksFor(groupKey(g)).length===4)ready++});document.getElementById('status').textContent=ready+'/'+groups.length+' complete'}
document.addEventListener('change',event=>{
  const input=event.target;
  if(!input.matches('input[type=checkbox]'))return;
  const group=input.dataset.group;
  const checked=Array.from(inputs(group,true),choice=>+choice.value);
  if(checked.length>4){input.checked=false;return}
  saved[group]=checked;
  save();
})
document.getElementById('download').onclick=()=>{
  const picks=[];
  for(const g of groups){
    const k=groupKey(g), chosen=picksFor(k);
    if(chosen.length!==4){
      document.getElementById('themeFilter').value='';
      document.getElementById('speciesFilter').value='';
      filter();
      document.querySelector('article[data-group="'+k+'"]').scrollIntoView();
      alert('Choose four candidates for '+k+'.');
      return
    }
    const candidates=chosen.map(variant=>g.candidates.find(candidate=>candidate.variant===variant));
    picks.push({axis:g.axis,species:g.species,candidates});
  }
  const blob=new Blob([JSON.stringify({schema:'garden-young-picks/v1',picks},null,2)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='young-picks.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
const reset=document.getElementById('clear');
if(Object.keys(defaults).length)reset.textContent='Reset to Terra?s picks';
reset.onclick=()=>{
  if(!confirm('Reset picks in this browser?'))return;
  saved={};
  apply();
  save();
};
const modeButton=document.getElementById('displayMode');
function updateMode(){modeButton.textContent=document.documentElement.dataset.mode==='light'?'Switch to dim mode':'Switch to light mode'}
modeButton.onclick=()=>{
  const mode=document.documentElement.dataset.mode==='light'?'dim':'light';
  document.documentElement.dataset.mode=mode;
  try{localStorage.setItem('garden-young-display-mode',mode)}catch{}
  updateMode();
};
updateMode();
const themes=Array.from(new Set(groups.map(g=>g.axis))).sort();themes.forEach(t=>document.getElementById('themeFilter').add(new Option(t,t)));
function filter(){const t=document.getElementById('themeFilter').value,s=document.getElementById('speciesFilter').value.toLowerCase();document.querySelectorAll('article[data-group]').forEach(el=>{const g=groups.find(x=>groupKey(x)===el.dataset.group);el.hidden=!!((t&&g.axis!==t)||(s&&!g.species.toLowerCase().includes(s)))})}
document.getElementById('themeFilter').onchange=filter;document.getElementById('speciesFilter').oninput=filter;apply();update();'''
    picker_script = picker_script.replace("__DATA__", payload).replace("__DEFAULTS__", defaults)
    final_html = '''<!doctype html><html lang="en" data-mode="dim"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Young sprite picker</title>
<script>try{if(localStorage.getItem('garden-young-display-mode')==='light')document.documentElement.dataset.mode='light'}catch{}</script>
<style>
html{
  color-scheme:dark;
  --page:#111713;
  --panel:#19221c;
  --header:#151d17;
  --text:#bbcabd;
  --muted:#93a798;
  --link:#a0c6ac;
  --selected:#22382a;
  --accent:#639b78;
  --edge:#384b3e;
  background:var(--page);
}
html[data-mode="light"]{
  color-scheme:light;
  --page:#f4f4ed;
  --panel:#fff;
  --header:#f4f4ed;
  --text:#27352b;
  --muted:#59665c;
  --link:#225b3a;
  --selected:#e4f4e8;
  --accent:#20854b;
  --edge:#aebcaf;
}
body{font:15px system-ui;background:var(--page);color:var(--text);margin:18px}header{position:sticky;top:0;background:var(--header);padding:12px;z-index:3;border-bottom:1px solid var(--edge)}button{font:inherit;padding:8px 14px;margin-right:8px;cursor:pointer;background:var(--panel);color:var(--text);border:1px solid var(--edge);border-radius:5px}a{color:var(--link)}:focus-visible{outline:2px solid var(--accent);outline-offset:3px}#status{font-weight:bold}article{background:var(--panel);padding:14px;margin:14px 0;border-radius:12px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}h2{width:150px}img{object-fit:contain;border:0;image-rendering:pixelated}.mature,.choice{display:flex;flex-direction:column;align-items:center;gap:5px}.choices{display:flex;gap:8px;flex-wrap:wrap}.choice{border:2px solid transparent;padding:5px;cursor:pointer}.choice:has(input:checked){border-color:var(--accent);background:var(--selected)}.choice input{accent-color:var(--accent)}.tiles{display:flex;gap:2px;align-items:flex-end;height:116px;padding-bottom:12px}.choice{min-width:146px}.mature{margin-right:12px}article[hidden]{display:none}article{scroll-margin-top:140px}.hex{position:relative;display:inline-flex;width:var(--hex-width);height:var(--hex-width);justify-content:center;align-items:flex-end}.hex::before{content:"";position:absolute;bottom:0;width:100%;height:var(--hex-height);background:var(--soil);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}.hex img{position:relative;bottom:calc(var(--hex-height) / 2 - 3px)}.panel img{background:transparent}small{color:var(--muted)}
</style></head><body><header><a href="audit.html">Open art audit</a> · <button id="displayMode" type="button">Switch to light mode</button><button id="download">Download picks</button><button id="clear">Clear picks</button><span id="status"></span><p>__PICKER_HELP__</p><label>Theme <select id="themeFilter"><option value="">All</option></select></label> <label>Species <input id="speciesFilter" placeholder="filter species"></label></header><main>__CARDS__</main><script>__SCRIPT__</script></body></html>'''.replace("__CARDS__", "".join(cards)).replace("__SCRIPT__", picker_script).replace(
        "__PICKER_HELP__",
        "Terra?s four picks are on the left. Uncheck a pick to try another." if terra_picks else "Pick four young plants per group.",
    )
    _atomic(out / "index.html", final_html)
