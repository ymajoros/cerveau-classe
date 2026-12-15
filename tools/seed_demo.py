"""Creates a demo class for the step 6 class review.

Ten groups join, train their digit on real handwritten 8x8 digits like the web client does
(three drawings of their own digit, one of each other digit, then corrections until their
neuron is right on all of them), and the facilitator opens step 6.

Digits: UCI "Optical Recognition of Handwritten Digits" (CC BY 4.0), downloaded once into
tools/data/. Pixels of 8 or more out of 16 are lit.

Usage: python3 tools/seed_demo.py BASE_URL ACCESS_FILE [lang] [seed]
The facilitator password and private recovery link are written to ACCESS_FILE, never printed.
"""
import json, os, random, secrets, sys, urllib.error, urllib.request, uuid

BASE, ACCESS = sys.argv[1].rstrip('/'), sys.argv[2]
LANG = sys.argv[3] if len(sys.argv) > 3 else 'fr'
SEED = int(sys.argv[4]) if len(sys.argv) > 4 else 2026
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
DATA = os.path.join(DATA_DIR, 'optdigits.tra')
SOURCE = 'https://archive.ics.uci.edu/ml/machine-learning-databases/optdigits/optdigits.tra'


def req(path, body=None, bearer=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(BASE + path, data=data, method='POST' if data else 'GET')
    if data:
        request.add_header('Content-Type', 'application/json')
    if bearer:
        request.add_header('Authorization', 'Bearer ' + bearer)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
            return response.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as error:
        return error.code, None


def forward(w, x, b):
    return b + sum(a * c for a, c in zip(w, x))


def correction(group, digit, score):
    return int(digit == group) - int(score > 0)


if not os.path.exists(DATA):
    os.makedirs(DATA_DIR, exist_ok=True)
    urllib.request.urlretrieve(SOURCE, DATA)
digits = {d: [] for d in range(10)}
for line in open(DATA):
    *values, label = map(int, line.split(','))
    pixels = [int(v >= 8) for v in values]
    if sum(pixels) >= 6:
        digits[label].append(pixels)
rng = random.Random(SEED)

password = secrets.token_urlsafe(9)
status, created = req('/api/classes', {'password': password})
assert status == 200, status
code, token, session = created['code'], created['token'], created['session']


def teacher(action, data):
    return req(f'/api/classes/{code}/{action}', {**data, 'participant': 'teacher', 'token': session, 'name': 'Animateur'})


teams = []
for _ in range(10):
    pid = str(uuid.uuid4())
    status, joined = req(f'/api/classes/{code}/join', {'participant': pid, 'lang': LANG})
    assert status == 200, status
    status, renamed = req(f'/api/classes/{code}/rename-group', {'participant': pid, 'name': joined['name']})
    assert status == 200, status
    teams.append({'id': pid, 'group': joined['group'], 'name': renamed['name']})
assert teacher('phase', {'phase': 5})[0] == 200


def state(pid):
    return req(f'/api/classes/{code}/state', bearer=pid)[1]


def train(team, digit, pixels, repeat_of=None):
    neuron = state(team['id'])['neurons'].get(str(team['group']))
    score = forward(neuron['weights'], pixels, neuron['bias']) if neuron else 0
    body = {'digit': digit, 'pixels': pixels, 'correction': correction(team['group'], digit, score),
            'participant': team['id'], 'name': team['name']}
    if repeat_of:
        body['repeat_of'] = repeat_of
    status, _ = req(f'/api/classes/{code}/train', body)
    assert status == 200, (status, team['group'], digit)


for team in teams:
    group = team['group']
    plan = [(group, p) for p in rng.sample(digits[group], 3)]
    plan += [(d, rng.choice(digits[d])) for d in range(10) if d != group]
    rng.shuffle(plan)
    for digit, pixels in plan:
        train(team, digit, pixels)
    for _ in range(200):
        current = state(team['id'])
        neuron = current['neurons'][str(group)]
        wrong = [s for s in current['samples'] if s['group'] == group and s.get('id') and not s.get('repeat_of')
                 and not s.get('collective') and (forward(neuron['weights'], s['pixels'], neuron['bias']) > 0) != (s['digit'] == group)]
        if not wrong:
            break
        train(team, wrong[0]['digit'], wrong[0]['pixels'], repeat_of=wrong[0]['id'])
    req(f'/api/classes/{code}/progress', {'participant': team['id'], 'name': team['name'], 'group': group,
                                          'phase': 5, 'done': {'5': True}, 'seen': len(plan)})

assert teacher('phase', {'phase': 6})[0] == 200
final = req(f'/api/classes/{code}/state', bearer=session)[1]
drawings = [s for s in final['samples'] if s.get('id') and not s.get('repeat_of') and not s.get('collective')]
with open(ACCESS, 'w') as f:
    f.write(f'code={code}\npassword={password}\nrecovery={BASE}/?animateur&lang={LANG}#reprise={code}&cle={token}\n')
os.chmod(ACCESS, 0o600)
print(f'class {code}: {len(final["neurons"])} neurons, {len(drawings)} class drawings; access in {ACCESS}')
