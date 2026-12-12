# Comptroller

**Autonomous intelligence. Quantum-resistant security.**

The website for Comptroller, a decentralized security and governance protocol that oversees, audits and protects autonomous AI agents using post-quantum cryptography. Built on Solana.

Follow us on X: [@ComptrollerLive](https://x.com/ComptrollerLive)

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup |
| `styles.css` | Styles, pixel animations, responsive rules |
| `script.js` | Rendering, scroll effects, interactive sections, wallet connect |
| `logo.png` | Logo and favicon |

Plain HTML, CSS and JavaScript. No build step and no dependencies. Fonts (Silkscreen, IBM Plex Mono) load from Google Fonts.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy on GitHub Pages

1. Push these files to the root of your repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.

The site goes live at `https://<your-username>.github.io/<repo-name>/` within a minute or two. To use your own domain, add it under **Settings → Pages → Custom domain**.

## Wallet connect

The **Connect wallet** button connects to Phantom, Solflare or Backpack when one is installed in the visitor's browser, shows the shortened address once connected, and disconnects on a second click. It only requests a connection; it never asks the wallet to sign or send anything.
