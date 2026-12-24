# -*- coding: utf-8 -*-
"""ミミの声（VOICEVOX:ずんだもん あまあま）で、足りない音声だけを作る道具
使い方：1) VOICEVOX を起動する  2) このフォルダで  python make_voice.py  を実行
結果は voice フォルダに入り、口の動きデータ voice/manifest.js も自動で更新される。
（Python 3.8以上。ffmpeg があれば mp3、なければ wav で保存）"""
import json, re, os, sys, math, wave, array, shutil, subprocess, urllib.request, urllib.parse
BASE = os.environ.get('VOICEVOX_URL', 'http://127.0.0.1:50021'); SPEAKER = 1   # 1 = ずんだもん（あまあま）
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'voice')
YOMI = [('DWA', 'ディーダブリューエー'), ('171', 'いちなないち'), ('119番', 'ひゃくじゅうきゅうばん'), ('110番', 'ひゃくとおばん'), ('1人1日', 'ひとりいちにち'), ('1日と15日', 'ついたちとじゅうごにち'), ('「お・か・し・も」', '「おかしも」')]
plain = lambda s: re.sub(r'\{([^|}]+)\|[^}]+\}', r'\1', s).replace('／', '')
src = open(os.path.join(ROOT, 'questions.js'), encoding='utf-8').read()
jobs = {}
for m in re.finditer(r"\{id:(\d+),.*?q:'(.*?)',\s*c:\['(.*?)','(.*?)','(.*?)'\],\s*exp:'(.*?)'", src, re.S):
    i = m.group(1)
    for k, t in zip(('q', 'c1', 'c2', 'c3', 'exp'), m.groups()[1:]): jobs['q%s_%s' % (i, k)] = plain(t)
for m in re.finditer(r"\b((?:voice|label|pet)_\w+):'(.*?)'", src): jobs[m.group(1)] = m.group(2)
def post(path, data=None):
    r = urllib.request.Request(BASE + path, data=data if data is not None else b'', headers={'Content-Type': 'application/json'}, method='POST')
    return urllib.request.urlopen(r, timeout=120).read()
def envelope(path):
    with wave.open(path) as w: sr = w.getframerate(); a = array.array('h', w.readframes(w.getnframes()))
    n = sr // 25; r = [math.sqrt(sum(x * x for x in a[i:i + n]) / n) for i in range(0, len(a), n)]; pk = sorted(r)[int(len(r) * .95)] or 1
    return ''.join(str(min(9, int(max(0, v / pk - .06) * 9.6))) for v in r)
mf = os.path.join(OUT, 'manifest.js'); t = open(mf, encoding='utf-8').read(); man = json.loads(t[t.index('{'):t.rindex('}') + 1])
todo = [k for k in jobs if k + '.mp3' not in man and k + '.wav' not in man]
print('全%d本のうち、作るのは%d本です。' % (len(jobs), len(todo)))
if '--list' in sys.argv:
    for k in todo: print(k, jobs[k])
    sys.exit()
ff = shutil.which('ffmpeg')
for n, k in enumerate(todo, 1):
    text = jobs[k]
    for a, b in YOMI: text = text.replace(a, b)
    try: q = json.loads(post('/audio_query?' + urllib.parse.urlencode({'text': text, 'speaker': SPEAKER})))
    except OSError: sys.exit('VOICEVOXにつながりません。VOICEVOXを起動してから、もう一度実行してください。')
    wav = os.path.join(OUT, k + '.wav'); open(wav, 'wb').write(post('/synthesis?speaker=%d' % SPEAKER, json.dumps(q).encode())); e = envelope(wav); name = k + '.wav'
    if ff and subprocess.run([ff, '-v', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '48k', os.path.join(OUT, k + '.mp3')]).returncode == 0: os.remove(wav); name = k + '.mp3'
    man[name] = e; open(mf, 'w', encoding='utf-8').write('/* 音声ファイル名 : 口の動き(25コマ/秒, 0-9) */\nwindow.VOICE=' + json.dumps(man, separators=(',', ':')).replace('","', '",\n"') + ';\n'); print('%d/%d %s' % (n, len(todo), jobs[k][:30]))
print('できました。アプリを開き直してください。')
