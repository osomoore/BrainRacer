"""Write the offline Garden sprite picker and Young render progress page."""
import hashlib
import html
import json
import os
import tempfile
from pathlib import Path

from render_theme_catalog import GROUPS
from select_theme_art import tree_season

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


def _img(src, width, css_class=""):
    class_attr = ' class="{}"'.format(html.escape(css_class, quote=True)) if css_class else ""
    return '<img src="{}" width="{}" height="{}"{} alt="" loading="lazy">'.format(html.escape(src, quote=True), width, width, class_attr)


def _hex(src, size, soil):
    art_size = {38: 30, 103: 82}[size]
    return '<span class="hex" style="--soil:{};--hex-width:{}px;--hex-height:{}px">{}</span>'.format(soil, size, round(size * 2 / 3), _img(src, art_size))


def _picker_row(stage, key, group, candidates, prefix, ranks, defaults=None):
    """Render one ranked, independently selectable row of candidates."""
    if ranks and (len(ranks) != 4 or len(set(ranks)) != 4 or not set(ranks) <= {c["variant"] for c in candidates}):
        raise ValueError(f"Expected exactly four valid Terra picks for {stage} {key}")
    soil = SOIL.get(group["axis"], "#8a5a34")
    defaults = ranks if defaults is None else defaults
    display_order = ranks or defaults
    rank = {variant: index for index, variant in enumerate(display_order, 1)}
    terra_rank = {variant: index for index, variant in enumerate(ranks, 1)}
    ranked = sorted(candidates, key=lambda candidate: rank.get(candidate["variant"], len(rank) + 1))
    choices = []
    for candidate in ranked:
        variant = candidate["variant"]
        rank_label = " (Terra {})".format(terra_rank[variant]) if variant in terra_rank else ""
        image = prefix + candidate["file"]
        choices.append('<label class="choice"><input type="checkbox" data-stage="{}" data-group="{}" value="{}"{}><span>v{}{}</span><div class="panel">{}</div><div class="tiles">{} {}</div><small>{:.3f} - seed {}</small></label>'.format(
            stage, html.escape(key, quote=True), variant, " checked" if variant in defaults else "", variant, rank_label,
            _img(image, 64, "primary-preview"), _hex(image, 38, soil), _hex(image, 103, soil), candidate["occupancy"], candidate["seed"],
        ))
    row = '<div class="options-row"><b class="row-label">{}</b><div class="choices">{}</div></div>'.format(stage.title(), "".join(choices))
    prompt = group.get("caption", "")
    return row + (
        '<div class="rerun-row" data-stage="{}" data-group="{}">'
        '<label><input type="checkbox" class="rerun-check"> Request {} rerun</label>'
        '<div class="rerun-details" hidden>'
        '<b>Original prompt</b><pre class="rerun-prompt">{}</pre>'
        '<label>Guidance or issues<textarea class="rerun-guidance" rows="3"></textarea></label>'
        '</div></div>'
    ).format(stage, html.escape(key, quote=True), stage.title(), html.escape(prompt))


def _user_picks(groups, mature_groups):
    """Load optional explicit selections from the adjacent portable backup."""
    path = Path(__file__).with_name("user-picks.json")
    if not path.is_file():
        return {"young": {}, "mature": {}}
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("schema") != "garden-plant-picks/v1" or not isinstance(data.get("stages"), dict):
        raise ValueError(f"Invalid user picks file: {path}")
    selections = {"young": {}, "mature": {}}
    catalogs = {"young": groups, "mature": mature_groups}
    for stage, items in data["stages"].items():
        if stage not in catalogs or not isinstance(items, list):
            raise ValueError(f"Invalid {stage} groups in {path}")
        catalog = {f"{g['axis']}/{g['species']}": g for g in catalogs[stage]}
        for item in items:
            if (not isinstance(item, dict) or not isinstance(item.get("axis"), str)
                    or not isinstance(item.get("species"), str) or not isinstance(item.get("candidates"), list)):
                raise ValueError(f"Malformed {stage} selection in {path}")
            key = f"{item['axis']}/{item['species']}"
            group = catalog.get(key)
            # A saved complete-catalog backup can accompany a pilot/partial render.
            if group is None:
                continue
            if key in selections[stage] or len(item["candidates"]) > 4:
                raise ValueError(f"Unknown, duplicate, or oversized {stage} selection: {key}")
            valid = {candidate["variant"]: candidate for candidate in group["candidates"]}
            variants = []
            for candidate in item["candidates"]:
                variant = candidate.get("variant") if isinstance(candidate, dict) else None
                if variant not in valid or variant in variants or candidate.get("file") != valid[variant]["file"]:
                    raise ValueError(f"Invalid candidate in {stage} selection: {key}")
                variants.append(variant)
            selections[stage][key] = variants
    return selections


def _mature_picker(out, young_groups):
    mature_root = out.parent / "theme-render"
    index = mature_root / "expanded-manifest.json"
    if not index.is_file():
        return [], {}

    records = json.loads(index.read_text(encoding="utf-8"))["groups"]
    source = {f"{group['axis']}/{group['species']}": group for group in records}
    young_keys = {f"{group['axis']}/{group['species']}" for group in young_groups}
    if source.keys() != young_keys or len(records) != len(source):
        return [], {}

    rank_path = mature_root / "terra-picks.json"
    mature_ranks = json.loads(rank_path.read_text(encoding="utf-8")) if rank_path.is_file() else {}
    groups = []
    for young in young_groups:
        key = f"{young['axis']}/{young['species']}"
        record = source[key]
        candidates = record["candidates"]
        if len(candidates) != 8 or {candidate["variant"] for candidate in candidates} != set(range(1, 9)):
            raise ValueError(f"Expected variants 1-8 for mature {key}")
        ranks = mature_ranks.get(key, [])
        if ranks and (len(ranks) != 4 or len(set(ranks)) != 4 or not set(ranks) <= set(range(1, 9))):
            raise ValueError(f"Invalid Terra ranks for mature {key}")
        groups.append({"axis": record["axis"], "species": record["species"], "caption": record["caption"],
                       "candidates": candidates, "defaults": ranks or [1, 2, 3, 4]})
    return groups, mature_ranks


def _zone_cards(groups, mature_groups, young_ranks, mature_ranks):
    by_key = {(group["axis"], group["species"]): group for group in groups}
    mature_by_key = {(group["axis"], group["species"]): group for group in mature_groups}
    shared_trees = list(dict.fromkeys(group["species"] for group in groups if group["axis"] == "natural"))
    zones = []
    for zone, zone_name in GROUPS.items():
        local = [group for group in groups if group["axis"] == zone]
        shared = [by_key.get((tree_season(species, zone), species), by_key[("natural", species)])
                  for species in shared_trees]
        sections = []
        for category in ("flowers", "bushes", "trees"):
            cards = []
            plants = [group for group in local if group["category"] == category]
            if category == "trees":
                plants += shared
            for group in plants:
                axis, species = group["axis"], group["species"]
                key = f"{axis}/{species}"
                young = {**group, "axis": zone, "caption": group["candidates"][0]["caption"]}
                rows = [_picker_row("young", key, young, group["candidates"], "", young_ranks.get(key, []))]
                mature = mature_by_key.get((axis, species))
                if mature:
                    themed = {**mature, "axis": zone}
                    rows.append(_picker_row("mature", key, themed, mature["candidates"],
                                            "../theme-render/", mature_ranks.get(key, []), mature["defaults"]))
                title = f"{zone_name} {species.replace('-', ' ').title()}"
                note = f'<small class="shared-tree">Shared tree ({axis})</small>' if axis != zone else ""
                cards.append(
                    f'<section class="plant-group" data-species="{html.escape(species, quote=True)}">'
                    f'<h4>{html.escape(title)}</h4>{note}<div class="group-scroll">'
                    f'<div class="group-rows">{"".join(rows)}</div></div></section>'
                )
            if cards:
                sections.append(f'<section class="zone-type"><h3>{category.title()}</h3>{"".join(cards)}</section>')
        if sections:
            zones.append(f'<section class="zone-panel" data-zone="{zone}"><h2>{zone_name}</h2>{"".join(sections)}</section>')
    return "".join(zones)


def write_gallery(out, groups, failures, elapsed, final=False):
    """Atomically write live progress and, when final, the pickable index.

    Candidate and mature paths are relative to out. Each group has axis,
    species, mature and candidates[{variant,file,occupancy,seed}].
    """
    out = Path(out)
    review_path = out / "terra-picks.json"
    terra_picks = json.loads(review_path.read_text(encoding="utf-8")) if final and review_path.is_file() else {}
    mature_groups, mature_terra = _mature_picker(out, groups) if final else ([], {})
    user_picks = _user_picks(groups, mature_groups) if final else {"young": {}, "mature": {}}
    cards = _zone_cards(groups, mature_groups, terra_picks, mature_terra) if final else ""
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
    defaults = json.dumps({**terra_picks, **user_picks["young"]}, ensure_ascii=False).replace("</", "<\\/")
    mature_defaults = {group["axis"] + "/" + group["species"]: group["defaults"] for group in mature_groups}
    mature_ranked_json = json.dumps(list(mature_terra), ensure_ascii=False).replace("</", "<\\/")
    mature_data = json.dumps(mature_groups, ensure_ascii=False).replace("</", "<\\/")
    mature_defaults_json = json.dumps({**mature_defaults, **user_picks["mature"]}, ensure_ascii=False).replace("</", "<\\/")
    supplied_defaults = bool(user_picks["young"] or user_picks["mature"])
    storage_suffix = ""
    if supplied_defaults:
        digest = hashlib.sha256(json.dumps(user_picks, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()[:10]
        storage_suffix = "-" + digest
    picker_script = '''const young=__DATA__,youngDefaults=__DEFAULTS__,mature=__MATURE__,matureDefaults=__MATURE_DEFAULTS__,matureRanked=__MATURE_RANKED__;
const stages={
  young:{groups:young,defaults:youngDefaults,key:'garden-young-picks-v2__STORAGE_SUFFIX__'},
  mature:{groups:mature,defaults:matureDefaults,key:'garden-mature-picks-v1__STORAGE_SUFFIX__'}
};
const saved={young:load(stages.young),mature:load(stages.mature)};
function load(config){
  try{
    const current=localStorage.getItem(config.key);
    if(current!==null)return JSON.parse(current);
    if(config===stages.young){
      const previous=JSON.parse(localStorage.getItem('garden-young-picks-v1')||'{}');
      return Object.fromEntries(Object.entries(previous).filter(([,picks])=>picks.length));
    }
  }catch{}
  return {};
}
const rerunStorage='garden-plant-reruns-v1__STORAGE_SUFFIX__';
const rerunRows=new Map();
for(const row of document.querySelectorAll('.rerun-row')){
  const [axis,species]=row.dataset.group.split('/');
  const stage=row.dataset.stage,key=stage+'/'+row.dataset.group;
  if(!rerunRows.has(key))rerunRows.set(key,{stage,axis,species,prompt:row.querySelector('.rerun-prompt').textContent,views:[]});
  rerunRows.get(key).views.push({
    check:row.querySelector('.rerun-check'),
    details:row.querySelector('.rerun-details'),
    guidance:row.querySelector('.rerun-guidance')
  });
}
let rerunNotes={};
try{rerunNotes=JSON.parse(localStorage.getItem(rerunStorage)||'{}') ?? {}}catch{}
function applyRerun(key){
  const request=rerunNotes[key];
  for(const view of rerunRows.get(key).views){
    view.check.checked=request?.requested===true;
    view.details.hidden=!view.check.checked;
    const guidance=request?.guidance ?? '';
    if(view.guidance.value!==guidance)view.guidance.value=guidance;
  }
}
function applyReruns(){
  for(const key of rerunRows.keys())applyRerun(key);
}
function saveReruns(){
  try{localStorage.setItem(rerunStorage,JSON.stringify(rerunNotes))}catch{}
}
for(const [key,row] of rerunRows){
  for(const view of row.views){
    const update=()=>{
      rerunNotes[key]={requested:view.check.checked,guidance:view.guidance.value};
      if(!view.check.checked&&!view.guidance.value)delete rerunNotes[key];
      applyRerun(key);
      saveReruns();
    };
    view.check.addEventListener('change',update);
    view.guidance.addEventListener('input',update);
  }
}
function rerunBackup(){
  const backup=[];
  for(const [key,row] of rerunRows){
    const note=rerunNotes[key];
    if(note?.requested||note?.guidance){
      const {stage,axis,species,prompt}=row;
      backup.push({stage,axis,species,prompt,...note});
    }
  }
  return backup;
}
function validateReruns(items){
  if(!Array.isArray(items))throw new Error('Rerun requests must be a list.');
  const result={};
  for(const item of items){
    const key=item?.stage+'/'+item?.axis+'/'+item?.species;
    if(!rerunRows.has(key)||Object.hasOwn(result,key)||typeof item.requested!=='boolean'||typeof item.guidance!=='string'){
      throw new Error('Unknown, duplicate, or malformed rerun request: '+key+'.');
    }
    result[key]={requested:item.requested,guidance:item.guidance};
  }
  return result;
}
applyReruns();
function groupKey(group){return group.axis+'/'+group.species}
function candidates(stage,key){return document.querySelectorAll('input[data-stage="'+stage+'"][data-group="'+key+'"]')}
function picksFor(stage,key){return saved[stage][key] ?? stages[stage].defaults[key] ?? []}
function applyStage(stage){
  for(const group of stages[stage].groups){
    const key=groupKey(group),selected=picksFor(stage,key);
    candidates(stage,key).forEach(input=>input.checked=selected.includes(+input.value));
  }
  filterGroups();
}
function updateStatus(stage){
  let ready=0;
  for(const group of stages[stage].groups)if(picksFor(stage,groupKey(group)).length===4)ready++;
  document.getElementById('status-'+stage).textContent=ready+'/'+stages[stage].groups.length+' complete';
}
function saveStage(stage){
  try{localStorage.setItem(stages[stage].key,JSON.stringify(saved[stage]))}catch{}
  updateStatus(stage);
}
function stageBackup(stage){
  return stages[stage].groups.map(group=>{
    const selected=picksFor(stage,groupKey(group));
    return {axis:group.axis,species:group.species,candidates:selected.map(variant=>group.candidates.find(candidate=>candidate.variant===variant))};
  });
}
function downloadBackup(){
  const stagesToSave={young:stageBackup('young')};
  if(stages.mature.groups.length)stagesToSave.mature=stageBackup('mature');
  const blob=new Blob([JSON.stringify({schema:'garden-plant-picks/v1',stages:stagesToSave,reruns:rerunBackup()},null,2)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='garden-plant-picks.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  setMessage('Downloaded picks backup.');
}
function validateStage(stage,items){
  if(!Array.isArray(items))throw new Error('The '+stage+' picks must be a list.');
  const catalog=new Map(stages[stage].groups.map(group=>[groupKey(group),group]));
  if(items.length!==catalog.size)throw new Error('The '+stage+' backup does not match this catalog.');
  const result={};
  for(const item of items){
    if(!item||typeof item.axis!=='string'||typeof item.species!=='string'||!Array.isArray(item.candidates))throw new Error('A '+stage+' group is malformed.');
    const key=item.axis+'/'+item.species,group=catalog.get(key);
    if(!group||Object.hasOwn(result,key)||item.candidates.length>4)throw new Error('Unknown or repeated '+stage+' group: '+key+'.');
    const validCandidates=new Map(group.candidates.map(candidate=>[candidate.variant,candidate]));
    const seen=new Set();
    for(const candidate of item.candidates){
      if(!candidate||!Number.isInteger(candidate.variant)||seen.has(candidate.variant))throw new Error('Repeated or invalid variant in '+key+'.');
      const known=validCandidates.get(candidate.variant);
      if(!known||candidate.file!==known.file)throw new Error('Variant path does not match the catalog in '+key+'.');
      seen.add(candidate.variant);
    }
    result[key]=item.candidates.map(candidate=>candidate.variant);
  }
  if(Object.keys(result).length!==catalog.size)throw new Error('The '+stage+' backup is missing groups.');
  return result;
}
async function importBackup(file){
  try{
    const data=JSON.parse(await file.text());
    let incoming;
    if(data?.schema==='garden-plant-picks/v1'&&data.stages&&typeof data.stages==='object'){
      const keys=Object.keys(data.stages);
      if(!keys.length||keys.some(key=>!['young','mature'].includes(key)))throw new Error('The combined backup has invalid stages.');
      incoming={};
      for(const stage of keys){
        if(stage==='mature'&&!stages.mature.groups.length)throw new Error('This picker has no Mature catalog.');
        incoming[stage]=validateStage(stage,data.stages[stage]);
      }
    }else if(data?.schema==='garden-young-picks/v1'||data?.schema==='garden-mature-picks/v1'){
      const stage=data.schema==='garden-young-picks/v1'?'young':'mature';
      if(stage==='mature'&&!stages.mature.groups.length)throw new Error('This picker has no Mature catalog.');
      incoming={[stage]:validateStage(stage,data.picks)};
    }else throw new Error('Unsupported picks file.');
    const importedReruns=Object.hasOwn(data,'reruns')?validateReruns(data.reruns):undefined;
    for(const [stage,stagePicks] of Object.entries(incoming)){
      saved[stage]=stagePicks;
      saveStage(stage);
      applyStage(stage);
    }
    if(importedReruns){
      rerunNotes=importedReruns;
      applyReruns();
      saveReruns();
    }
    setMessage('Imported '+Object.keys(incoming).join(' and ')+' picks'+(importedReruns?' and rerun notes.':'.'));
  }catch(error){
    setMessage('Import failed: '+error.message,true);
  }
}
function setMessage(message,isError=false){
  const status=document.getElementById('pickerMessage');
  status.textContent=message;
  status.dataset.error=isError?'true':'false';
}
function resetStage(stage){
  if(!confirm('Reset '+stage+' picks in this browser?'))return;
  saved[stage]={};
  applyStage(stage);
  saveStage(stage);
  setMessage(stage[0].toUpperCase()+stage.slice(1)+' picks reset.');
}
function filterGroups(){
  const selected=document.getElementById('themeFilter').value;
  const species=document.getElementById('speciesFilter').value.trim().toLowerCase().replaceAll(' ','-');
  const completion=document.getElementById('completionFilter').value;
  for(const zone of document.querySelectorAll('.zone-panel')){
    for(const section of zone.querySelectorAll('.zone-type')){
      for(const group of section.querySelectorAll('.plant-group')){
        const incomplete=Array.from(group.querySelectorAll('.options-row')).some(row=>row.querySelectorAll('.choice input:checked').length!==4);
        group.hidden=!group.dataset.species.includes(species)||(completion==='incomplete'&&!incomplete);
      }
      section.hidden=!section.querySelector('.plant-group:not([hidden])');
    }
    zone.hidden=!!((selected&&zone.dataset.zone!==selected)||!zone.querySelector('.zone-type:not([hidden])'));
  }
}
document.addEventListener('change',event=>{
  const input=event.target;
  if(!input.matches('.choice input[type=checkbox]'))return;
  const stage=input.dataset.stage,key=input.dataset.group;
  const checked=Array.from(input.closest('.options-row').querySelectorAll('.choice input:checked'),choice=>+choice.value);
  if(checked.length>4){input.checked=false;return}
  saved[stage][key]=checked;
  for(const choice of candidates(stage,key))choice.checked=checked.includes(+choice.value);
  saveStage(stage);
  filterGroups();
});
document.getElementById('downloadPicks').onclick=downloadBackup;
document.getElementById('importPicks').onclick=()=>document.getElementById('importFile').click();
document.getElementById('importFile').onchange=event=>{
  const file=event.target.files[0];
  if(file)importBackup(file);
  event.target.value='';
};
document.getElementById('clearYoung').onclick=()=>resetStage('young');
document.getElementById('clearYoung').textContent=Object.keys(youngDefaults).length?(__HAS_USER_YOUNG__?"Reset Young to saved defaults":"Reset Young to Terra's picks"):'Clear Young picks';
if(stages.mature.groups.length){
  document.getElementById('clearMature').onclick=()=>resetStage('mature');
  document.getElementById('clearMature').textContent=__HAS_USER_MATURE__?"Reset Mature to saved defaults":matureRanked.length?"Reset Mature to Terra's picks":'Clear Mature picks';
}
const zoom=document.getElementById('previewZoom');
function applyZoom(){
  const value=Number(zoom.value);
  document.documentElement.style.setProperty('--preview-zoom',value/100);
  zoom.setAttribute('aria-valuetext',value===0?'Native 100%':value===100?'Fit width':value+'% toward fit width');
}
try{zoom.value=localStorage.getItem('garden-sprite-preview-zoom')||'100'}catch{zoom.value='100'}
zoom.addEventListener('input',()=>{
  try{localStorage.setItem('garden-sprite-preview-zoom',zoom.value)}catch{}
  applyZoom();
});
const modeButton=document.getElementById('displayMode');
function updateMode(){modeButton.textContent=document.documentElement.dataset.mode==='light'?'Switch to dim mode':'Switch to light mode'}
modeButton.onclick=()=>{
  const mode=document.documentElement.dataset.mode==='light'?'dim':'light';
  document.documentElement.dataset.mode=mode;
  try{localStorage.setItem('garden-young-display-mode',mode)}catch{}
  updateMode();
};
updateMode();
for(const zone of document.querySelectorAll('.zone-panel')){
  document.getElementById('themeFilter').add(new Option(zone.querySelector('h2').textContent,zone.dataset.zone));
}
document.getElementById('themeFilter').onchange=filterGroups;
document.getElementById('completionFilter').onchange=filterGroups;
document.getElementById('speciesFilter').oninput=filterGroups;
applyStage('young');
applyStage('mature');
updateStatus('young');
if(stages.mature.groups.length)updateStatus('mature');
applyZoom();
'''
    picker_script = picker_script.replace("__DATA__", payload).replace("__DEFAULTS__", defaults).replace("__MATURE__", mature_data).replace("__MATURE_DEFAULTS__", mature_defaults_json).replace("__MATURE_RANKED__", mature_ranked_json).replace("__STORAGE_SUFFIX__", storage_suffix).replace("__HAS_USER_YOUNG__", str(bool(user_picks["young"])).lower()).replace("__HAS_USER_MATURE__", str(bool(user_picks["mature"])).lower())
    final_html = '''<!doctype html><html lang="en" data-mode="dim"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Garden plant picker</title>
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
body{font:15px system-ui;background:var(--page);color:var(--text);margin:18px}header{position:sticky;top:0;background:var(--header);padding:12px;z-index:3;border-bottom:1px solid var(--edge)}button{font:inherit;padding:8px 14px;margin:4px;cursor:pointer;background:var(--panel);color:var(--text);border:1px solid var(--edge);border-radius:5px}a{color:var(--link)}:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.stage-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.status{font-weight:bold;margin-right:12px}.zoom-control{display:inline-flex;align-items:center;gap:8px}.zoom-control input{width:180px}
.zone-panel{background:var(--panel);border:1px solid var(--edge);border-radius:12px;padding:12px;margin:18px 0}
.zone-panel>h2{font-size:24px;margin:4px 0 12px}
.zone-type>h3{font-size:18px;margin:16px 0 8px;color:var(--link)}
.plant-group{background:var(--page);padding:12px;margin:10px 0;border-radius:8px}
.plant-group>h4{display:inline-block;margin:2px 10px 10px 0;font-size:17px}
.shared-tree{font-size:13px}
.group-scroll{width:100%;overflow-x:auto}.group-rows{width:100%;min-width:1340px}.options-row{display:grid;grid-template-columns:78px minmax(0,1fr);align-items:stretch;border-top:1px solid var(--edge);padding:8px 0}.row-label{display:flex;align-items:center;padding-left:6px}
.rerun-row{position:sticky;left:0;max-width:min(100%,calc(100vw - 72px));padding:0 6px 8px}
.rerun-row>label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.rerun-details{max-width:900px;margin:8px 0;padding:12px;border:1px solid var(--edge);border-radius:5px}
.rerun-prompt{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 12px;font:inherit}
.rerun-guidance{display:block;box-sizing:border-box;width:100%;margin-top:5px;resize:vertical;font:inherit;color:var(--text);background:var(--page);border:1px solid var(--edge);border-radius:5px;padding:8px}
.choices{min-width:0;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px}.choice{min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:5px 2px;border:2px solid transparent;cursor:pointer;text-align:center;overflow:hidden}.choice:has(input:checked){border-color:var(--accent);background:var(--selected)}.choice input{accent-color:var(--accent)}.panel{width:100%;display:flex;justify-content:center;align-items:center;min-height:68px}.primary-preview{display:block;width:calc(64px + (100% - 64px) * var(--preview-zoom, 1));max-width:100%;height:auto;object-fit:contain;image-rendering:pixelated}.tiles{display:flex;gap:2px;align-items:flex-end;height:116px;padding-bottom:12px}.hex{position:relative;display:inline-flex;width:var(--hex-width);height:var(--hex-width);justify-content:center;align-items:flex-end}.hex::before{content:"";position:absolute;bottom:0;width:100%;height:var(--hex-height);background:var(--soil);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}.hex img{position:relative;bottom:calc(var(--hex-height) / 2 - 3px)}img{object-fit:contain;border:0;image-rendering:pixelated}small{color:var(--muted)}[hidden]{display:none!important}
</style></head><body><header><div class="toolbar"><a href="audit.html">Young art audit</a><button id="displayMode" type="button">Switch to light mode</button><button id="downloadPicks" type="button">Download picks</button><button id="importPicks" type="button">Import picks</button><input id="importFile" type="file" accept="application/json,.json" hidden><label class="zoom-control">Preview size <span>Native 100% (64 px)</span><input id="previewZoom" type="range" min="0" max="100" value="100" aria-label="Primary preview size"><span>Fit width</span></label></div><div class="stage-tools"><button id="clearYoung" type="button">Clear Young picks</button><span class="status" id="status-young"></span>__MATURE_CONTROLS__<span id="pickerMessage" role="status" aria-live="polite"></span></div><div class="filters"><label>Zone <select id="themeFilter"><option value="">All</option></select></label> <label>Species <input id="speciesFilter" placeholder="filter species"></label> <label>Completion <select id="completionFilter"><option value="all">All groups</option><option value="incomplete">Incomplete</option></select></label></div></header><main>__CARDS__</main><script>__SCRIPT__</script></body></html>'''.replace("__CARDS__", cards).replace("__SCRIPT__", picker_script).replace("__MATURE_CONTROLS__", '<button id="clearMature" type="button">Clear Mature picks</button><span class="status" id="status-mature"></span>' if mature_groups else "")
    _atomic(out / "index.html", final_html)
