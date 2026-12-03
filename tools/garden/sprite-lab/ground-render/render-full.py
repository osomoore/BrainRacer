"""Render explicit ground batches with RD Flow 64; the default is the rocky pilot only."""
import argparse
import io
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

HOST = 'http://127.0.0.1:8188'
HERE = Path(__file__).resolve().parent
COLORS = {
    'meadow': ('bright grass green', 'warm brown earth and butter yellow flecks'),
    'wetland': ('blue green and teal', 'dark damp earth and pale aqua mineral flecks'),
    'hills': ('muted olive and leaf green', 'warm ochre earth and golden yellow stones'),
    'woodland': ('deep forest green', 'dark brown earth and warm amber mineral flecks'),
    'rocky': ('sage green', 'cool blue gray stones and silver blue mineral flecks'),
    'sandy': ('warm olive and sage green', 'golden yellow sand and warm orange mineral flecks'),
    'yard': ('neutral tended olive green', 'muted olive brown earth and pale sandy mineral flecks'),
}
SOIL = {
    'meadow': 'warm medium brown dirt with deeper brown shadows and tan highlights',
    'wetland': 'muted dark gray olive dirt with moss gray highlights',
    'hills': 'golden ochre brown dirt with deep ochre shadows and golden tan highlights',
    'woodland': 'deep dark umber brown dirt with brown earth highlights',
    'rocky': 'cool gray-brown soil, predominantly blue gray and slate gray, with charcoal gray shadows and light silver gray highlights; no warm brown, chocolate brown, or terracotta brown',
    'sandy': 'warm orange tan dirt with ochre brown shadows and pale sandy highlights',
    'yard': 'muted neutral olive tan dirt with darker gray olive shadows and pale buff highlights',
}
STATES = ('wild', 'cleared')

def caption(theme, state):
    greens = {'meadow': 'muted desaturated meadow sage and olive green', 'wetland': 'muted desaturated teal sage and olive green', 'hills': 'muted desaturated golden sage and olive green', 'woodland': 'muted desaturated deep forest sage and olive green', 'sandy': 'muted desaturated sandy sage and olive green', 'yard': 'muted desaturated neutral tended sage and olive green'}
    green, mineral = greens[theme], COLORS[theme][1]
    if state == 'wild':
        surface = f'A ground material of rough {theme} earth with patchy, short weedy vegetation: {green} is the dominant surface color, mixed with exposed earth and {mineral}. No bright lawn green or solid turf field.'
        if theme == 'yard': surface += ' A kept home yard, the tidiest ground, with restrained short vegetation.'
    elif theme == 'yard':
        surface = 'A ground material of a neatly tended cleared home yard, no grass or weeds. The dominant surface is neutral olive tan with darker gray olive shadows and pale buff highlights, with subtle pale sandy mineral flecks; no warm brown, chocolate brown, or terracotta brown.'
    else:
        surface = f'A ground material of bare cleared soil, no grass or weeds. For a {theme} garden the dominant surface is {SOIL[theme]}, with subtle {mineral}.'
        if theme == 'wetland': surface += ' No warm brown, chocolate brown, or terracotta brown.'
    return (f'{surface} ' 'Fine gravel, tiny pebbles and coarse grains only a few pixels across, densely and evenly scattered over the whole surface; no large rocks or boulders. ' 'An even continuous surface fills the image. Light comes from the upper left. ' 'Vivid natural colors, dark outlines, crisp hard-edged shading, opaque background.')

def api(path, payload=None):
    data = json.dumps(payload).encode('utf-8') if payload is not None else None
    req = urllib.request.Request(HOST + path, data=data, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)

def run(theme, state, batch):
    seed = 346000 + list(COLORS).index(theme) * 1000 + list(STATES).index(state) * 100 + batch * 10 + (1 if theme == 'woodland' and state == 'cleared' and batch == 1 else 0)
    graph = {
        'loader': {'class_type': 'RDFlow64Loader', 'inputs': {'text_device': 'auto', 'model_device': 'auto', 'precision': 'auto'}},
        'generate': {'class_type': 'RDFlow64Generate', 'inputs': {'rd_flow_64': ['loader', 0],
            'caption': caption(theme, state), 'seed': seed, 'batch_size': 4, 'background': 'opaque',
            'steps': 16, 'guidance': 4, 'scale': 1, 'palette': ''}},
        'save': {'class_type': 'SaveImage', 'inputs': {'images': ['generate', 3],
            'filename_prefix': f'ground_r4_{theme}_{state}_{batch}'}},
    }
    prompt_id = api('/prompt', {'prompt': graph, 'client_id': 'garden-ground-g2'})['prompt_id']
    print(f'Submitted {theme} {state} batch {batch + 1}: {prompt_id}', flush=True)
    while True:
        entry = api('/history/' + prompt_id).get(prompt_id)
        if entry and entry.get('status', {}).get('status_str') == 'error':
            raise RuntimeError(str(entry['status']))
        if entry and entry.get('status', {}).get('completed'):
            break
        time.sleep(2)
    images = entry['outputs']['save']['images']
    if len(images) != 4:
        raise ValueError(f'Expected four images, got {len(images)}')
    dest = HERE / 'renders' / theme / state / 'r4'
    dest.mkdir(parents=True, exist_ok=True)
    for index, meta in enumerate(images, batch * 4 + 1):
        query = urllib.parse.urlencode({k: meta.get(k, '') for k in ('filename', 'subfolder', 'type')})
        with urllib.request.urlopen(HOST + '/view?' + query, timeout=30) as response:
            image = Image.open(io.BytesIO(response.read())).convert('RGBA')
        if image.size != (64, 64) or image.getchannel('A').getextrema() != (255, 255):
            raise ValueError(f'Expected opaque 64x64: {theme} {state} {index}')
        image.save(dest / f'{index:02}.png')
    return {'round': 4, 'theme': theme, 'state': state, 'batch': batch + 1, 'seed': seed, 'prompt_id': prompt_id, 'caption': caption(theme, state)}

def main():
    themes = ['meadow', 'wetland', 'hills', 'woodland', 'sandy', 'yard']
    queue = api('/queue')
    if queue['queue_running'] or queue['queue_pending']:
        raise RuntimeError('ComfyUI queue is not clear; nothing submitted')
    jobs = [{'theme': t, 'state': state, 'caption': caption(t, state)} for t in themes for state in STATES]
    (HERE / 'jobs-full.json').write_text(json.dumps(jobs, indent=2) + '\n', encoding='utf-8')
    manifest_path = HERE / 'manifest-full.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else []
    for theme in themes:
        for state in STATES:
            for batch in range(2):
                paths = [HERE / 'renders' / theme / state / 'r4' / f'{i:02}.png' for i in range(batch * 4 + 1, batch * 4 + 5)]
                if all(p.exists() for p in paths): continue
                if any(p.exists() for p in paths): raise RuntimeError('Partial batch exists; resolve before rerunning')
                manifest.append(run(theme, state, batch))
                manifest_path.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print('Full run finished.', flush=True)

if __name__ == '__main__':
    main()
