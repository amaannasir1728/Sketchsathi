"""End-to-end test: tutorials, masterclasses, photo guide, AR (fake camera) and 2-player Draw & Guess.
Run: pip install playwright && playwright install chromium && python tests/test_app.py"""
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(HERE, '..', 'www')
OUT = os.path.join(HERE, 'shots')
CHROME = os.environ.get('CHROME_PATH')  # optional custom Chromium
os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', WWW], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
BASE = 'http://localhost:8765/index.html'
errors = []
fake = open(os.path.join(HERE, 'fakepeer.js')).read()

def watch(p, tag):
    p.on('console', lambda m: errors.append(f'[{tag}] {m.type}: {m.text}') if m.type == 'error' else None)
    p.on('pageerror', lambda e: errors.append(f'[{tag}] PAGEERROR: {e}'))

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME,
                               args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['camera'])
        ctx.add_init_script(fake)
        ctx.add_init_script("setInterval(()=>{const m=document.querySelector('#modal'); if(m && !m.classList.contains('hidden') && /Badge unlocked/.test(m.textContent)) m.querySelector('[data-close]').click()},250)")
        p = ctx.new_page(); watch(p, 'A')
        p.goto(BASE + '#/learn'); p.wait_for_timeout(800)
        p.screenshot(path=f'{OUT}/01_learn.png')
        n = p.locator('.tcard').count(); print('tutorial cards:', n)
        p.goto(BASE + '#/t/owl'); p.wait_for_timeout(500)
        for i in range(3): p.click('#next'); p.wait_for_timeout(250)
        p.click('#topActions button:nth-child(2)')  # grid
        p.wait_for_timeout(1000); p.screenshot(path=f'{OUT}/02_tutorial.png')
        for i in range(4): p.click('#next'); p.wait_for_timeout(150)
        p.wait_for_timeout(600); p.screenshot(path=f'{OUT}/03_complete.png'); p.evaluate("document.querySelector('#modal').classList.add('hidden')")
        # masterclasses
        for lid in ['values', 'shadow', 'forms', 'curves', 'p1', 'p2']:
            p.goto(BASE + f'#/master/{lid}'); p.wait_for_timeout(500)
            p.screenshot(path=f'{OUT}/m_{lid}.png')
        # photo guide
        p.goto(BASE + '#/photo'); p.wait_for_timeout(500)
        with p.expect_file_chooser() as fc: p.click('#pick')
        fc.value.set_files(os.path.join(HERE, 'sample.jpg'))
        p.wait_for_selector('#stage img', timeout=20000); p.wait_for_timeout(500)
        p.screenshot(path=f'{OUT}/04_guide1.png')
        for i in range(4): p.click('#next'); p.wait_for_timeout(200)
        p.screenshot(path=f'{OUT}/05_guide5.png')
        for i in range(2): p.click('#next'); p.wait_for_timeout(200)
        p.screenshot(path=f'{OUT}/06_guide7.png')
        # portrait guide (face construction steps)
        p.goto(BASE + '#/photo'); p.wait_for_timeout(500)
        with p.expect_file_chooser() as fc: p.click('#pick')
        fc.value.set_files(os.path.join(HERE, 'portrait.png'))
        p.wait_for_selector('#stage img', timeout=60000); p.wait_for_timeout(500)
        print('portrait mode:', p.inner_text('.pill:not(.accent)'))
        shots = {0: 'p1', 3: 'p4', 4: 'p5', 5: 'p6', 8: 'p9'}
        for i in range(9):
            if i in shots: p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/{shots[i]}.png')
            if i < 8: p.click('#next'); p.wait_for_timeout(250)
        p.click('#toAR'); p.wait_for_timeout(2500)
        p.click('#arTabs [data-p=adjust]'); p.wait_for_timeout(300)
        p.screenshot(path=f'{OUT}/07_ar.png')
        p.click('#arShot'); p.wait_for_timeout(800)
        p.click('#arClose'); p.wait_for_timeout(500)
        p.goto(BASE + '#/me/gallery'); p.wait_for_timeout(800)
        p.screenshot(path=f'{OUT}/08_me.png')
        p.goto(BASE + '#/grid'); p.wait_for_timeout(300)

        # ---- multiplayer with 2 tabs ----
        p.goto(BASE + '#/play'); p.wait_for_timeout(400)
        p.fill('#gName', 'Amaan')
        p.evaluate("document.querySelector('#gRounds').value=1; document.querySelector('#gTime').value='45'")
        p.click('#gCreate'); p.wait_for_selector('.code', timeout=8000)
        code = p.inner_text('.code'); print('room code', code)
        q = ctx.new_page(); watch(q, 'B')
        q.goto(BASE + '#/play'); q.wait_for_timeout(400)
        q.fill('#gName', 'Friend'); q.fill('#gCode', code); q.click('#gJoin')
        try:
            q.wait_for_selector('#rPlayers .player', timeout=8000)
        except Exception as e:
            print('B view:', q.inner_text('#view')[:400]); print('A view:', p.inner_text('#view')[:300]); print(errors[:20]); raise
        p.wait_for_timeout(600)
        p.screenshot(path=f'{OUT}/09_lobby.png')
        p.click('#ovStart')
        for turn in range(2):
            p.wait_for_timeout(700)
            drawer, guesser = (p, q) if p.locator('[data-w]').count() else (q, p)
            drawer.locator('[data-w]').first.click(); drawer.wait_for_timeout(400)
            word = drawer.inner_text('#rWord').replace('  ', ' ').strip()
            box = drawer.locator('#rCanvas').bounding_box()
            drawer.mouse.move(box['x'] + 40, box['y'] + 40); drawer.mouse.down()
            for k in range(20): drawer.mouse.move(box['x'] + 40 + k * 12, box['y'] + 40 + (k % 5) * 15)
            drawer.mouse.up(); guesser.wait_for_timeout(500)
            ink = guesser.evaluate("(()=>{const d=document.querySelector('#rCanvas').getContext('2d').getImageData(0,0,800,600).data;let n=0;for(let i=0;i<d.length;i+=4) if(d[i]<200) n++; return n})()")
            print(f'turn {turn}: word={word!r} ink-on-guesser={ink} masked={guesser.inner_text("#rWord")!r}')
            guesser.fill('#rInput', 'wrongguess'); guesser.press('#rInput', 'Enter')
            guesser.fill('#rInput', word); guesser.press('#rInput', 'Enter')
            guesser.wait_for_timeout(600)
            if turn == 0: guesser.screenshot(path=f'{OUT}/10_reveal.png'); drawer.screenshot(path=f'{OUT}/10b_drawer.png')
            p.wait_for_timeout(5200)
        p.wait_for_timeout(500)
        p.screenshot(path=f'{OUT}/11_over.png')
        print('over text:', p.inner_text('#rOverlay')[:120].replace('\n', ' | '))
        print('chat B:', q.inner_text('#rChat')[:300].replace('\n', ' | '))
        b.close()
finally:
    srv.terminate()
print('ERRORS:', len(errors))
for e in errors[:30]: print(e)
