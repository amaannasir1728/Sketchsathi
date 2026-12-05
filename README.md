# SketchSathi ✏️ – Free Drawing App (Android + Web)

Ek **100% free, ad-free, open-source** drawing app personal use ke liye. Isme Artscrew jaise saare features hain, par code, tutorials aur design sab original hain. Koi paid tier nahi, koi tracking nahi, saara data phone pe hi rehta hai.

## Features

| Feature | Kya karta hai | File |
|---|---|---|
| Step-by-step tutorials | 17 original tutorials (Animals, Nature, People, Objects, Vehicles, Cartoon, Food). Har step animate hota hai aur naye strokes orange mein dikhte hain | `www/js/tutorials-data.js`, `tutorials.js` |
| Unlimited tutorials | Kisi bhi photo se apna tutorial banao ("My Guides") | `photoguide.js` |
| Proportion grid | 3×3 se 15×15 tak, colour, diagonals, cell labels (A1, B2…) | `grid.js` |
| Photo → 9-step guide | Portrait: on-device face landmarks (face-api) se head circle → centre/brow lines + jaw → eye/nose/mouth guides + ears → features → face & hair outline → full line art → pencil shading. Baaki photos: bade shapes → details → shading. Auto head-and-shoulders crop | `guide2.js` |
| Masterclasses (6) | Light & Value, Shadows on Form, 3D Forms, Curves, 1-pt aur 2-pt Perspective, sab interactive canvas ke saath | `masterclass.js` |
| AR tracing camera | Opacity, line-art threshold, invert, pinch scale/rotate, mirror/flip, center, screen lock (long-press se unlock), paper focus lock, torch, 1x–3x zoom, photo + video progress capture, lightbox mode | `ar.js` |
| Draw & Guess multiplayer | Quickplay public rooms, 4-letter private rooms, 1–10 rounds, easy/medium/hard/mixed, custom secret words, hints, scoring | `game.js`, `words.js` |
| Tracking | Daily streak, 15 badges, bookmarks, completed list, drawing-time counter, 5-week heatmap, gallery, JSON backup/restore | `store.js`, `profile.js` |

## APK kaise milega (free, bina Android Studio ke)

| Step | Kya karna hai |
|---|---|
| 1 | GitHub pe naya repo banao (jaise `sketchsathi`) aur ye poora folder push karo |
| 2 | Repo → **Actions** tab → "Build Android APK" apne aap chalega (~6–8 min) |
| 3 | Repo → **Releases** → `latest` → `SketchSathi.apk` phone pe download karo |
| 4 | Phone pe "Install unknown apps" allow karke APK install karo |
| 5 | (Optional) Settings → Pages → Source: **GitHub Actions**, phir Actions → "Deploy web version" → **Run workflow**. Isse web version `https://<username>.github.io/sketchsathi/` pe bhi chalega (PWA, "Add to Home screen") |

```bash
git init && git add . && git commit -m "SketchSathi v1"
git branch -M main
git remote add origin https://github.com/<username>/sketchsathi.git
git push -u origin main
```

## Local development

```bash
npm install                 # Node 24+ chahiye (Capacitor 9)
npm run serve               # http://localhost:8080 pe web version
npm run sync                # www/ ko android/ mein copy karta hai
npm run build:apk           # Android SDK + Java 21 ho toh local APK build
```

Tests (Playwright, fake camera aur 2-tab multiplayer ke saath):

```bash
pip install playwright && playwright install chromium
python tests/test_app.py
```

## Architecture

| Layer | Tech | Kyun |
|---|---|---|
| UI | Vanilla JS ES modules + CSS, hash router | Koi build step nahi, fast, offline |
| Android | Capacitor 9 (WebView wrapper) | Ek hi code se APK + web |
| Image processing | Canvas + custom blur/Sobel/NMS/hysteresis | Free, on-device, internet nahi chahiye |
| Multiplayer | WebRTC peer-to-peer via PeerJS free cloud signalling | Koi server/backend ka kharcha nahi |
| Storage | localStorage (progress) + IndexedDB (photos, videos) | Data sirf aapke phone pe |
| CI/CD | GitHub Actions → APK release + GitHub Pages | Free build aur hosting |

## Notes / limitations

- **Multiplayer**: room banane wale ka phone "host" hota hai. Kuch strict mobile networks direct WebRTC block karte hain; tab Wi-Fi try karo. Free PeerJS server down ho toh apna `peerjs-server` Render/Railway free tier pe host karke `game.js` mein `new Peer(id, { host, port, path })` set karo.
- **Torch / focus lock / hardware zoom** sirf un phones pe chalte hain jinka camera browser ko ye controls deta hai. Zoom ke liye digital fallback hai.
- APK debug key se signed hai. Personal use ke liye ye theek hai. Play Store pe daalna ho toh release keystore banana padega.
- Tutorials original hain. Celebrity ya anime tutorials ke liye "Photo → Drawing" use karo, jo aapki apni photo se tutorial banata hai.
