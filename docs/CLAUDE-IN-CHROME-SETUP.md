# Put Living World online and polish the repo (for Claude in Chrome)

This file is for **Claude in Chrome** (the browser extension), working in your own signed-in GitHub account. Open the repo page in Chrome, open Claude in Chrome, and paste the prompt below. It does each step in the web page; you approve anything it asks about.

Repo: https://github.com/Danger-Khan/Living-World
Expected live site: https://danger-khan.github.io/Living-World/

---

## Prompt to paste into Claude in Chrome

```text
I'm signed in to GitHub as Danger-Khan. Work only on the repo https://github.com/Danger-Khan/Living-World.
Do not change its visibility, do not delete or rename anything, do not touch any other repo or account setting,
and ask me before any step not listed here.

1. Turn on GitHub Pages
   - Open the repo, then Settings, then Pages.
   - Under "Build and deployment", set Source to "Deploy from a branch".
   - Set Branch to "main" and folder to "/ (root)", then click Save.
   - Wait about two minutes, refresh, and tell me the URL shown under "Your site is live at".

2. Fill in the About box on the repo's main page (the gear icon next to "About")
   - Description: Real-time 3D world in the browser: city, village, farms, forest, mountains, river, beach and sea, with 12 switchable shader effects, live Peshawar time and weather, and 13 animal species that behave like the real ones.
   - Website: tick "Use your GitHub Pages website".
   - Topics: threejs, webgl, glsl, shaders, procedural-generation, real-time-rendering, volumetric-fog, planar-reflection, creative-coding, simulation, peshawar, pakistan, portfolio
   - Keep "Releases" and "Deployments" ticked. Save.

3. Create the first release
   - Open "Releases", then "Draft a new release".
   - Tag: v1.0.0 (create it on main). Title: Living World v1.0.0
   - Notes:
     First public release.
     - Procedural world: city with school, university, fire and police stations, gas station, bazaar, food stalls, taxi stand, port, flyover and underpass, tower under construction, city wall with gates; village; farmland; forest; mountains; river with two bridges; beach; sea; badlands.
     - 12 switchable shader effects: procedural noise, normal mapping, roughness map, ambient occlusion, soft shadows, subsurface scattering, planar reflection, water caustics, Fresnel rim light, volumetric fog, emissive bloom, ACES tone mapping.
     - Real Peshawar time, sun and moon, seasons, and live weather with an offline climate fallback.
     - 13 species (people, cattle, sheep, goats, water buffalo, markhor, chital, starlings, gulls, black kites, fruit bats, Indian bullfrogs, Asian toads) with researched behaviour; sources in SOURCES.md.
   - Publish the release.

4. Pin the repo on my profile
   - Open https://github.com/Danger-Khan, click "Customize your pins", tick Living-World, and save.
     Keep my other pinned repos unless there are already six, in which case ask me which one to unpin.

5. Check the live site
   - Open the Pages URL from step 1. Wait for "Growing the world…" to finish.
   - Tell me whether the 3D world appears with the "12 shader effects" panel on the left and "World controls" on the right,
     and whether the browser console shows any red errors.

When done, give me a short summary of each step and the live URL.
```

---

## Steps you do yourself (Claude in Chrome can't do these for you)

- **Social preview image:** Settings → General → Social preview → Upload an image. Use `screenshots/01-overview-autumn-afternoon.png` from this repo (download it first). This is the picture shown when the link is shared on LinkedIn or WhatsApp.
- **Licence (optional):** the code is "all rights reserved" for now. If you want others to reuse it, add a licence from the repo page with "Add file → Create new file", name it `LICENSE`, and pick a template such as MIT. That choice is yours.

## If something goes wrong

- **Pages shows a 404:** wait two more minutes, then check that Settings → Pages says branch `main`, folder `/ (root)`.
- **The page loads but stays on "Growing the world…":** open the browser console (F12). A message about modules or `importmap` means the browser is very old; Chrome, Edge, Firefox and Safari from 2023 or later work.
- **It runs slowly on a phone:** add `?q=low` to the address.
