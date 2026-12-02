import { createDeviceInput, type DeviceAction } from '../../shared/input/deviceInput';
import { getProfile, resolveActiveProfileId, type PlayerProfile } from '../../shared/profiles';
import { isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { jbqToday, localDateString } from '../../src/challenge/jbqScope';
import { Rng } from '../../src/core/rng';
import rawQuestions from '../../src/data/jbq.json';
import { JBQ_GARDEN_TOPICS } from '../../src/data/jbqGardenTopics';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { DECORATIONS } from './art';
import { gardenQuiz, type GardenQuestion } from './questions';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden, effectivePlantFor,
  recordQuestionVisited, setEnabledCategories, type DaySummary, type GardenAction, type PlantKind,
} from './rules';
import { GARDEN_PLAYERS_KEY, readGarden, readGardenEditTime, writeGarden } from './storage';
import { gardenView, type MapEdge, type MapTile } from './view';
import { currentWeekNewQuestions, findGardenRoute, generateGardenWorld, hexDistance, type GardenTile, type Hex } from './world';

const POINTS = [10,20,30] as const;
const CATEGORY = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' };
const CATEGORY_ICON = { 10: '✿', 20: '♣', 30: '▲' };
const STATE = { wild:'Wild', seedling:'Seedling', young:'Young', wilting:'Wilting', mature:'Mature' };
const HOME = '0,0';
const key = ({q,r}:Hex) => `${q},${r}`;
const topic = (id:string) => JBQ_GARDEN_TOPICS[id] ?? id;
const decorationTypes = new Map(Object.keys(JBQ_GARDEN_TOPICS).map((id,index) => [
  id,DECORATIONS[index % DECORATIONS.length],
]));
const questions: GardenQuestion[] = rawQuestions as GardenQuestion[];
const byId = new Map(questions.map(question => [question.id, question]));
const realToday = () => localDateString(new Date());
export function startGarden(profile: PlayerProfile, leave: (resumeId?: string) => void, canInitialize: boolean) {
  let scheduleToday = jbqToday();
  const existing = readGarden(profile.id);
  let editTime = readGardenEditTime(profile.id);
  let leaving = false;
  const switchProfile = (resumeId?: string) => {
    if (leaving) return;
    leaving = true;
    leave(resumeId);
  };
  const seed = existing?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  const state = existing ?? createGarden(seed,realToday(),POINTS,questions);
  const world = generateGardenWorld({seed,questions,schedule:JBQ_SCHEDULE,date:new Date(`${scheduleToday}T12:00:00`)});
  const worldTiles = new Map(world.tiles.map(tile => [key(tile),tile]));
  const start = key(world.origin);
  if (!existing || !worldTiles.has(state.position)) state.position = start;
  const daily = catchUpGarden(state,realToday(),questions);
  const save = () => {
    if (leaving || refreshProfile()) return;
    if (writeGarden(profile.id,state)) editTime = readGardenEditTime(profile.id);
    else notify('Garden changes could not be saved on this device.');
  };

  const directEdge = (a:string,b:string) => a < b ? `${a}|${b}` : `${b}|${a}`;
  const edges: MapEdge[] = world.edges.map(edge => ({
    key:directEdge(edge.a,edge.b),from:edge.a,to:edge.b,
    water:edge.stream ? 'stream' : edge.water ? 'river' : undefined,bridge:edge.bridge,
  }));
  const edgesByTile = new Map<string,MapEdge[]>();
  for (const edge of edges) {
    for (const k of [edge.from,edge.to]) {
      const list = edgesByTile.get(k) ?? [];
      list.push(edge);
      edgesByTile.set(k,list);
    }
  }
  if (!existing) {
    for (const tile of world.tiles) if (tile.kind==='entry') {
      state.paths.push(...(edgesByTile.get(key(tile)) ?? []).filter(edge=>!edge.water).slice(0,2).map(edge=>edge.key));
    }
  }
  const paths = new Set(state.paths);
  const rendered: MapTile[] = world.tiles.map(tile => ({
    ...tile, key:key(tile), region:tile.question?.region ?? tile.region ?? '',
    points:tile.question?.points, home:tile.kind==='house' && key(tile)===HOME,
    yard:tile.kind==='house', entry:tile.kind==='entry',
  }));
  let weekly = new Set(world.newQuestionIds);
  const isWeekly = (tile:MapTile) => weekly.has(worldTiles.get(tile.key)?.question?.id ?? 0);
  const native = (tile:GardenTile):PlantKind => {
    const v = tile.plant;
    return {variety:v?.variety ?? 'wildflower',color:v?.color ?? 0};
  };

  const app = document.querySelector<HTMLDivElement>('#app')!;
  app.innerHTML = `
    <header class="topbar">
      <a href="./" class="brand" aria-label="JBQ Garden, back to game launcher"><span class="brand-mark" aria-hidden="true">✿</span><strong>JBQ Garden</strong></a>
      <nav class="top-actions" aria-label="Garden tools">
        <a href="./" class="link-button game-link">All games</a>
        <button id="player-profile" aria-label="Switch profile"></button>
        <button id="mobile-tools">Tools</button>
        <button id="seeds">Seed collection</button>
        <button id="next" class="primary">Next day</button>
      </nav>
    </header>
    <main>
      <section class="intro"><div><h1>My garden</h1><p>Explore and grow your garden with Junior Bible Quiz.</p></div>
        <div class="day-chip"><span aria-hidden="true">☀</span><b id="day"></b></div>
      </section>
      <div class="game-layout">
        <section class="map-card" aria-label="Garden map">
          <div class="map">
            <canvas id="world" tabindex="0" aria-label="Garden map. Select a hex with the pointer or arrow keys and Enter."></canvas>
            <div class="map-toolbar">
              <div class="tool-row"><button id="nearby">Nearby plants</button><button id="overview">Overview</button></div>
              <button id="paths" aria-pressed="false">Edit paths</button>
            </div>
            <div class="map-controls" aria-label="Map view">
              <button id="zoom-in" aria-label="Zoom in">+</button><button id="zoom-out" aria-label="Zoom out">−</button>
              <button id="locate" title="Find gardener" aria-label="Find gardener">⌖</button>
              <button id="home" title="View the cottage" aria-label="View the cottage">⌂</button>
            </div>
          </div>
          <div class="map-caption"><p id="status" class="status" role="status">Choose a nearby plant to start tending.</p><span id="map-controls-hint">Drag to pan</span></div>
        </section>
        <aside class="sidebar" aria-label="Garden progress and tools">
          <section class="card week-card">
            <div class="week-title"><span class="week-mark" aria-hidden="true">⚑</span><h2>Weekly study</h2></div>
            <p id="week-info"></p><button id="week">Find study hexes</button>
          </section>
          <section class="card tile-info" id="tile-info" aria-label="Selected hex"></section>
          <section class="card"><h2>Garden journal</h2>
            <dl class="stats">
              <div><dd id="planted"></dd><dt>Planted</dt></div><div><dd id="mature"></dd><dt>Mature</dt></div>
              <div><dd id="wilting"></dd><dt>Need water</dt></div><div><dd id="regions"></dd><dt>Regions unlocked</dt></div>
            </dl>
          </section>
          <section class="card"><h2>Study categories</h2><div class="categories" id="categories"></div></section>
        </aside>
      </div>
    </main>
    <dialog id="panel" aria-labelledby="panel-title"></dialog>`;

  function el<T extends HTMLElement = HTMLElement>(id:string) { return document.querySelector<T>(`#${id}`)!; }
  const canvas = el<HTMLCanvasElement>('world');
  const panel = el<HTMLDialogElement>('panel');
  const details = el('tile-info');
  const status = el('status');
  const pathToggle = el<HTMLButtonElement>('paths');
  const profileButton = el<HTMLButtonElement>('player-profile');
  profileButton.textContent = profile.name;
  profileButton.onclick = () => switchProfile();
  const compact = matchMedia('(max-width: 790px), (pointer: coarse)');
  let selected = state.position, moving = false, landscaping = false, quizCount = 0, weekCursor = 0;
  let usingController = false, pathAnchor = '';
  let cooldownRefresh: ReturnType<typeof setTimeout> | undefined;
  const notify = (message:string) => {status.textContent=message;};

  function newNode<K extends keyof HTMLElementTagNameMap>(tag:K,text:string) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function button(label:string,run:()=>void,css='') {
    const node = newNode('button',label);
    node.type='button'; node.className=css; node.addEventListener('click',run);
    return node;
  }
  function toolRow(...buttons:HTMLButtonElement[]) {
    const row = document.createElement('div');
    row.className = 'tool-row'; row.append(...buttons);
    return row;
  }
  function open(title:string,...content:Node[]) {
    const heading=newNode('h2',title); heading.id='panel-title'; heading.tabIndex=-1;
    const close=button('×',()=>panel.close(),'close'); close.setAttribute('aria-label','Close');
    panel.replaceChildren(heading,close,...content);
    if (!panel.open) panel.showModal();
    panel.scrollTop=0;
    (usingController ? dialogControls()[0] ?? heading : heading).focus({preventScroll:true});
  }
  function dialogControls() {
    return Array.from(panel.querySelectorAll<HTMLElement>('button:not(.close):enabled, a[href]'));
  }
  const appearance = (tile:GardenTile) => {
    if (!tile.question) return undefined;
    const plant=effectivePlantFor(state,tile.question);
    if (!plant) return undefined;
    const kind = state.enabled.includes(tile.question.points) ? plant.kind : native(tile);
    return {state:plant.state,...kind};
  };
  const landmarkRegion = (tile:GardenTile) => tile.kind === 'decoration' ? tile.region : undefined;
  const hasPlaza = (tile:GardenTile) => {
    const region=landmarkRegion(tile);
    return Boolean(region && state.unlocked.includes(region));
  };
  const pathFor = (edge:MapEdge) => paths.has(edge.key);
  const scene = gardenView(canvas,{
    tiles:rendered, edges, seed,
    plant:tile=>appearance(worldTiles.get(tile.key)!),
    decoration:tile=>state.decorations[tile.key],
    isPlaza:tile=>hasPlaza(worldTiles.get(tile.key)!),
    isCurrent:isWeekly,
    hasPath:pathFor,
    select:tile=>selectTile(tile.key,compact.matches),
    selectEdge:editEdge,
  },state.position);

  function canWalk(tile:GardenTile) {
    if (tile.kind === 'decoration') return hasPlaza(tile);
    return !tile.question || appearance(tile)?.state !== 'wild';
  }
  function canExpand(tile:GardenTile) {
    if (!tile.question) return tile.kind === 'house' || tile.kind === 'entry' || hasPlaza(tile);
    const plant=appearance(tile)?.state;
    return plant !== 'wild' && plant !== 'wilting';
  }
  function navigable(edge:MapEdge) { return edge.water !== 'river' || Boolean(edge.bridge); }
  const neighbors=(from:string) => (edgesByTile.get(from) ?? []).filter(navigable)
    .map(edge => edge.from===from?edge.to:edge.from);
  function routeTo(goal:string) {
    const from = worldTiles.get(state.position)!;
    const to = worldTiles.get(goal)!;
    const find = (tile:GardenTile) => findGardenRoute(world,from,tile,canWalk,(a,b)=> {
      const edge=edgesByTile.get(key(a))?.find(edge=>edge.key===directEdge(key(a),key(b)));
      return edge && pathFor(edge) ? .77 : 1;
    });
    if (canWalk(to)) return find(to);
    if (!to.question) return null;
    const approaches = neighbors(goal).map(k=>worldTiles.get(k)!).filter(canExpand).flatMap(tile => {
      const route=find(tile);
      return route?[route]:[];
    });
    return approaches.sort((a,b)=>a.length-b.length)[0] ?? null;
  }
  function canTend(target:string) {
    return state.position === target || neighbors(target).includes(state.position) && canExpand(worldTiles.get(state.position)!);
  }
  function move(route:Hex[],after:()=>void=()=>{}) {
    moving=true;
    scene.move(route.map(key),()=>{
      state.position=key(route[route.length-1]);moving=false;save();renderDetails();after();
    });
  }
  function showActions() {
    const source=Array.from(details.querySelectorAll<HTMLButtonElement>('button'));
    if (!source.length) return;
    const options=document.createElement('div');
    options.className='choices';
    options.append(...source.map(control=>button(control.textContent ?? '',()=>control.click(),control.className)));
    open(details.querySelector('h2')?.textContent ?? 'Selected hex',
      ...Array.from(details.querySelectorAll('p')).map(p=>newNode('p',p.textContent ?? '')),options);
  }
  function selectTile(target:string,showOptions=false) {
    if (moving) return;
    selected=target;
    scene.select(target);
    const tile=worldTiles.get(target)!;
    const route=routeTo(target);
    if (route && route.length>1) {
      if (tile.question) notify(topic(tile.question.region));
      move(route,()=>{if(showOptions)showActions();});
      renderDetails();
      return;
    } else if (!route) {
      notify('Follow cultivated hexes. Restore any wilting plant at the edge before expanding from it.');
    } else {
      notify(tile.question?topic(tile.question.region):'');
    }
    renderDetails();
    if (showOptions) showActions();
  }

  function editEdge(edge:MapEdge) {
    const ends = [edge.from,edge.to].map(k => worldTiles.get(k)!);
    const regions=ends.map(tile=>tile.question?.region ?? landmarkRegion(tile));
    if (edge.water || regions.some(region=>region && !state.unlocked.includes(region)) || !regions.some(Boolean)) {
      notify('Choose a land edge in a completed region.');
      return;
    }
    if (paths.delete(edge.key)) {
      notify('Path removed.');
    } else {
      paths.add(edge.key);
      notify('Path added.');
    }
    state.paths=[...paths];
    save(); scene.refresh();
  }
  function decorate(tile:GardenTile) {
    const unlocked = new Set(state.unlocked.map(region=>decorationTypes.get(region)));
    const choices = document.createElement('div'); choices.className='choices';
    const set = (value?:string) => {
      if(value) state.decorations[key(tile)]=value; else delete state.decorations[key(tile)];
      save();scene.refresh();renderDetails();panel.close();
    };
    for (const item of DECORATIONS) if(unlocked.has(item)) choices.append(button(item,()=>set(item)));
    if(state.decorations[key(tile)]) choices.append(button('Remove decoration',()=>set()));
    open('Decorate this space',choices);
  }

  function renderDetails() {
    clearTimeout(cooldownRefresh);
    const tile=worldTiles.get(selected)!;
    const question=tile.question && byId.get(tile.question.id)!;
    if (!question) {
      if (hasPlaza(tile)) {
        details.replaceChildren(newNode('h2',topic(landmarkRegion(tile)!)),
          newNode('p',state.decorations[selected] ?? 'Landscaping space'),toolRow(button('Decorate',()=>decorate(tile))));
      } else if (tile.kind === 'house') {
        details.replaceChildren(newNode('h2','Garden cottage'),newNode('p','Choose a neighboring hex to keep exploring.'));
      } else {
        details.replaceChildren(newNode('h2',tile.kind === 'entry' ? 'Garden trailhead' : 'Landscaping space'),
          newNode('p',tile.kind === 'entry' ? 'Choose a nearby plant to begin.' : 'Complete this region to unlock the space.'));
      }
      return;
    }
    const plant=effectivePlantFor(state,question)!;
    const title=newNode('h2',topic(question.region));
    const kind=plant.state==='wild' || !state.enabled.includes(question.points) ? native(tile) : plant.kind;
    const progress=state.enabled.includes(question.points) && plant.state==='young' && plant.youngCareCount===1
      ? ' · 1 watering to mature' : state.enabled.includes(question.points) && plant.state==='mature' && plant.matureCareCount===1
        ? ' · 1 watering to seeds' : '';
    const summary=newNode('p',`${STATE[plant.state]} · ${question.points} points · ${kind.variety}${progress}`);
    details.replaceChildren(title,summary);
    if (moving) {details.append(newNode('p','Walking…'));return;}
    if (!canTend(selected)) {details.append(newNode('p','Reach this plant through cultivated hexes.'));return;}
    const eligibility=actionEligibility(state,question,Date.now());
    if (!eligibility.eligible) {
      if (eligibility.reason==='cooldown') {
        details.append(newNode('p','Try other plants, then come back.'));
        cooldownRefresh=setTimeout(renderDetails,Math.max(100,(state.progress[question.id]?.cooldownUntilMs ?? 0)-Date.now()+50));
      } else if (eligibility.reason==='disabled') details.append(newNode('p','Maintenance-free while this category is off.'));
      else if (eligibility.reason==='already-acted-today') details.append(newNode('p','Tended today.'));
      return;
    }
    const action=eligibility.action!;
    const tools = action==='cultivate'
      ? [button('Cultivate',()=>chooseSeed(tile,question,action),'primary')]
      : [button(action==='restore'?'Restore':'Water',()=>ask(tile,question,action),'primary'),
        button('Replant',()=>chooseSeed(tile,question,'replant'))];
    details.append(toolRow(...tools));
  }
  function chooseSeed(tile:GardenTile,question:GardenQuestion,action:GardenAction) {
    const choices=document.createElement('div'); choices.className='seed-list';
    choices.append(button(`Native ${native(tile).variety} · random color`,()=>ask(tile,question,action)));
    for (const packet of state.seeds) if(packet.points===question.points) {
      const label = `${packet.kind.variety} · ${colorLabel(packet.kind.color)} · ×${packet.count}`;
      choices.append(button(label,()=>ask(tile,question,action,packet.kind)));
    }
    open(action==='replant'?'Choose a replacement':'Choose what to plant',choices);
  }
  const colorLabel = (color:number) => (['Rose','Gold','Lilac','Cream','Peach','Pink','Lime','Blue'][color%8] ?? 'Mixed');
  function ask(tile:GardenTile,question:GardenQuestion,action:GardenAction,seedChoice?:PlantKind) {
    const now = Date.now();
    if (!canTend(key(tile)) || !actionEligibility(state,question,now).eligible) {panel.close();renderDetails();return;}
    recordQuestionVisited(state,question.id,now);
    const index=state.progress[question.id]?.quoteIndex ?? 0;
    const rng=new Rng(crypto.getRandomValues(new Uint32Array(1))[0] ^ ++quizCount);
    const quiz=gardenQuiz(question,index,questions,rng);
    const track=quiz.total>1?newNode('p',`${question.ref ?? 'Quotation'} · Section ${quiz.index+1} of ${quiz.total}`):undefined;
    const choices=document.createElement('div'); choices.className='choices';
    const outcome=newNode('p','');outcome.setAttribute('role','status');
    const choose=(value:string)=>{
      const correct=value===quiz.answer;
      const nativeKind={...native(tile),color:rng.int(0,7)};
      const result=applyAnswer(state,question,correct,Date.now(),questions,{action:action==='replant'?'replant':undefined,native:nativeKind,seed:seedChoice});
      save();
      if (!correct) {
        for(const b of choices.querySelectorAll('button')) {
          b.disabled=true;
          if(b.textContent===quiz.answer)b.classList.add('correct');
          else if(b.textContent===value)b.classList.add('incorrect');
        }
        outcome.textContent='The correct answer is highlighted. Visit another plant and try again later.';
        const done=button('Back to the garden',()=>panel.close(),'primary'); panel.append(done); done.focus();
        renderDetails();
        return;
      }
      panel.close();
      if (!result.action) {renderDetails();return;}
      const target=key(tile);
      const text = result.seedAwarded ? 'You collected a seed.' : ({
        cultivate:'Seedling planted.',replant:'Replacement seedling planted.',water:'Plant watered.',restore:'Plant restored.',
      }[result.action]);
      notify(result.unlocked.length?`${text} Unlocked landscaping in ${result.unlocked.map(topic).join(', ')}.`:text);
      scene.act(target,result.action==='restore'?'water':result.action);
      if (action==='cultivate' && state.position!==target) move([worldTiles.get(state.position)!,tile]);
      render();
    };
    for(const option of quiz.choices) choices.append(button(option,()=>choose(option)));
    const prompt=quiz.prefix?newNode('blockquote',quiz.prefix):undefined;
    open(question.q,...(track?[track]:[]),...(prompt?[prompt,newNode('p','Choose the next section.')]:[]),choices,outcome);
    save();
  }
  function nearby() {
    const choices = document.createElement('div'); choices.className='choices';
    const nearbyKeys=[state.position,...neighbors(state.position)];
    for(const k of nearbyKeys) {
      const tile=worldTiles.get(k)!;
      const q=tile.question;
      const p=appearance(tile);
      if(q && p) choices.append(button(`Q${q.id} · ${topic(q.region)} · ${STATE[p.state]}`,()=>{
        panel.close();scene.focus(k);selectTile(k,usingController || compact.matches);
      }));
    }
    open('Nearby plants',choices);
  }
  function showDay(summary:DaySummary) {
    if (!summary.advanced) return;
    const changes = summary.wilted.length
      ? `${summary.wilted.length} ${summary.wilted.length===1?'plant needs':'plants need'} water.`
      : 'No plants wilted.';
    open(`Garden day ${summary.toDay + 1}`,
      newNode('p',summary.advanced>1?`${summary.advanced} garden days passed.`:'A new garden day has started.'),
      newNode('p',changes),button('Back to the garden',()=>panel.close(),'primary'));
  }
  function render() {
    const plants = questions.filter(q=>state.enabled.includes(q.points)).map(q=>state.plants[q.id]);
    const count = (id:string,value:number) => {el(id).textContent=String(value);};
    el('day').textContent=`Day ${state.day+1}`;
    count('planted',plants.filter(p=>p && p.state!=='wild').length);
    count('mature',plants.filter(p=>p?.state==='mature').length);
    count('wilting',plants.filter(p=>p?.state==='wilting').length);
    count('regions',state.unlocked.length);
    el('week-info').textContent=weekly.size?`${weekly.size} study hexes marked on the map.`:'Choose any plant to review.';
    el('categories').replaceChildren(...categoryControls());
    renderDetails();scene.refresh();
  }
  function categoryControls(inDialog=false) {
    return POINTS.map(points=>{
      const on=state.enabled.includes(points);
      const node=button('',()=>{
        if (moving) return;
        const enabled=on?state.enabled.filter(p=>p!==points):[...state.enabled,points];
        setEnabledCategories(state,enabled,questions);
        if (!canWalk(worldTiles.get(state.position)!)) {
          state.position=start;selected=start;
          scene.resetPlayer(start);scene.focus(start);scene.select(start);
          notify('The gardener returned to the trailhead.');
        }
        save();render();
        if (inDialog) {
          studyCategories();
          panel.querySelector<HTMLElement>(`#garden-category-${points}`)?.focus();
        } else el(`category-${points}`).focus();
      });
      node.id=inDialog?`garden-category-${points}`:`category-${points}`;
      node.setAttribute('aria-pressed',String(on));
      const icon=newNode('span',CATEGORY_ICON[points]);icon.className='plant-dot';icon.setAttribute('aria-hidden','true');
      const toggle=newNode('span','');toggle.className='toggle';toggle.setAttribute('aria-hidden','true');
      node.append(icon,newNode('span',`${CATEGORY[points]} · ${points} pt`),toggle);
      return node;
    });
  }
  function studyCategories() {
    const categories=document.createElement('div');
    categories.className='categories';
    categories.append(...categoryControls(true));
    open('Study categories',categories);
  }

  el('next').onclick=()=>{
    const today=realToday();
    updateWeekly();
    const summary=catchUpGarden(state,today,questions);
    const extra=advanceGardenDay(state,state.realDate,questions);
    save();render();showDay({...extra,advanced:summary.advanced+extra.advanced,wilted:[...summary.wilted,...extra.wilted]});
  };
  el('seeds').onclick=()=>{
    const list=document.createElement('ul');
    for(const packet of state.seeds)list.append(newNode('li',`${packet.count} × ${packet.kind.variety}, ${colorLabel(packet.kind.color)} · ${CATEGORY[packet.points]}`));
    open('Seed collection',state.seeds.length?list:newNode('p','Water a mature plant on two separate days to collect its seeds.'));
  };
  el('nearby').onclick=nearby;
  el('zoom-in').onclick=()=>scene.zoom(1.24);
  el('zoom-out').onclick=()=>scene.zoom(1/1.24);
  el('locate').onclick=()=>scene.focus(state.position);
  el('home').onclick=()=>scene.focus(HOME);
  el('overview').onclick=()=>scene.overview();
  el('week').onclick=()=>{
    const weekTiles=rendered.filter(isWeekly);
    const candidates=weekTiles.filter(tile=>tile.points && state.enabled.includes(tile.points));
    const regionTiles=candidates.length?candidates:weekTiles;
    if (!regionTiles.length) return;
    const from=worldTiles.get(state.position)!;
    regionTiles.sort((a,b)=>hexDistance(a,from)-hexDistance(b,from));
    const target=regionTiles[weekCursor % regionTiles.length];
    weekCursor++; scene.focus(target.key);selectTile(target.key);
  };
  pathToggle.onclick=()=>{
    landscaping=!landscaping;
    pathAnchor='';
    pathToggle.setAttribute('aria-pressed',String(landscaping));
    scene.editPaths(landscaping);
    notify(landscaping
      ? usingController?'Choose two neighboring hexes to edit a land path.':'Select an edge in a completed region to add or remove a path.'
      : 'Path editing finished.');
  };

  function gardenTools() {
    const actions=document.createElement('div'); actions.className='choices';
    const command=(label:string,id:string,stay=false)=>button(label,()=>{
      if (!stay) panel.close();
      el(id).click();
    });
    actions.append(
      button('Resume garden',()=>{panel.close();canvas.focus({preventScroll:true});}),
      command('Next day','next'),command('Seed collection','seeds',true),
      button('Switch profile',()=>switchProfile()),
      button('Study categories',studyCategories),command('Find study hexes','week'),
      command('Overview','overview'),command('Find gardener','locate'),
      command('View the cottage','home'),command('Zoom in','zoom-in'),
      command('Zoom out','zoom-out'),command(landscaping?'Finish editing paths':'Edit paths','paths'),
      button('All games',()=>location.assign('./')),
    );
    if (familySync.enabled) actions.append(button('Family sync',()=>{
      panel.close();
      openFamilySyncPanel({ onClose: () => canvas.focus({preventScroll:true}) });
    }));
    open('Garden tools',actions);
  }
  function handlePad(action:DeviceAction) {
    if (isAdminPanelOpen()) return;
    if (!usingController) {
      usingController=true;
      app.classList.add('controller');
      el('map-controls-hint').textContent='D-pad explore · A select · B tools · X nearby';
    }
    if (panel.open) {
      if (action==='back' || action==='menu') {
        panel.close();
        canvas.focus({preventScroll:true});
        return;
      }
      const buttons=dialogControls();
      if (!buttons.length) return;
      const current=buttons.indexOf(document.activeElement as HTMLElement);
      if (action==='confirm') (buttons[current] ?? buttons[0]).click();
      else if (action==='up' || action==='left' || action==='down' || action==='right') {
        const step=action==='up' || action==='left'?-1:1;
        const index=current<0?0:Math.max(0,Math.min(buttons.length-1,current+step));
        buttons[index].focus();
      }
      return;
    }
    canvas.focus({preventScroll:true});
    if (action==='menu') gardenTools();
    else if (action==='back') {
      if (landscaping) pathToggle.click(); else gardenTools();
    } else if (action==='leftFace') nearby();
    else if (action==='topFace') el('week').click();
    else if (action==='confirm') {
      const target=scene.aimed();
      if (!landscaping) selectTile(target,true);
      else if (pathAnchor) {
        const edge=edgesByTile.get(pathAnchor)?.find(edge=>edge.key===directEdge(pathAnchor,target));
        if (edge) editEdge(edge); else notify('Choose neighboring hexes to edit their shared edge.');
        pathAnchor='';
      } else {
        pathAnchor=target;
        scene.select(target);
        notify('Choose the neighboring hex to edit its shared edge.');
      }
    } else scene.aim(action);
  }

  el('mobile-tools').onclick=gardenTools;
  const controller = createDeviceInput(window,{keyboard:false});
  function pollController() {
    for (const event of controller.poll()) {
      if (event.type==='action' && event.device.kind==='pad') handlePad(event.action);
    }
    requestAnimationFrame(pollController);
  }
  pollController();
  document.addEventListener('pointerdown',()=>{
    if (!usingController) return;
    usingController=false;
    app.classList.remove('controller');
    el('map-controls-hint').textContent='Drag to pan';
  });
  function updateWeekly() {
    const nextScheduleDate = jbqToday();
    if (nextScheduleDate!==scheduleToday) {
      scheduleToday=nextScheduleDate;
      weekly=new Set(currentWeekNewQuestions(questions,JBQ_SCHEDULE,new Date(`${scheduleToday}T12:00:00`)).map(q=>q.id));
      weekCursor=0;
    }
  }
  function checkDate() {
    if (panel.open || moving || realToday()<=state.realDate) return;
    updateWeekly();
    const summary=catchUpGarden(state,realToday(),questions);
    save();render();showDay(summary);
  }
  window.addEventListener('focus',checkDate);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate();});
  setInterval(()=>{if(!document.hidden)checkDate();},30_000);

  render();
  if (daily.advanced || (!existing && canInitialize)) save();
  showDay(daily);
  function refreshProfile(): boolean {
    const id = resolveActiveProfileId(profile.id);
    if (!id) { switchProfile(); return true; }
    if (id !== profile.id || readGardenEditTime(id) !== editTime) {
      switchProfile(id);
      return true;
    }
    profileButton.textContent = getProfile(id)?.name ?? profile.name;
    return false;
  }
  familySync.subscribeProfiles(id => { if (id === profile.id) refreshProfile(); });
  window.addEventListener('storage', event => {
    if (event.key === GARDEN_PLAYERS_KEY) refreshProfile();
  });
}
