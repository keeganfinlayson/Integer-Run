# Integer Runner v2.0.3

[Play Integer Runner](https://keeganfinlayson.github.io/Integer-Run/) · [Boss encounter](https://keeganfinlayson.github.io/Integer-Run/boss.html)

Widescreen (16:9) signed-integer crowd runner, with three levels, exact arithmetic, water/positive and fire/negative blobs, and a square Dr. Fin boss arena.

## Widescreen visual build
- Quiet gray bridge and fixed low-contrast road texture, with stone parapets, jungle cliffs, and a distant valley dissolving into mist.
- Responsive representative crowd visualization. Labels and the underlying arithmetic use exact integer values.
- World-positioned road signs warn of upcoming blue, red, and size gates.
- Sign-colored, ground-projected operation lights; no floating warning HUD.

## Boss v2.0.3
- Square arena with four incoming blob groups, two blue and two red.
- Three operations form in a one-second colored glow and then reveal their labels over 0.25 seconds.
- Positive addition, negative subtraction, and a third spot offering division around 88% of the time, multiplication around 12% of the time.
- Division rounds *up* using mathematical ceiling (−7 ÷ 3 = −2).
- Only one operation can be used per sign-wave cycle. All three reform at the next warning, preventing rapid operation farming.
- Zero and crossing-zero rules remain. The boss starts at 100.

## Source
The root `index.html` loads `blob-runner/src/{model,art,game}.js`, `environment.js`, and `blob-runner/src/styles.css`. The boss page loads `boss-src/{model,art,lab}.js` and `environment.js`. The source and image assets are hosted together for GitHub Pages.

Legacy source and build files under `blob-runner/` remain for reference, but the older build script does not produce this v2 page. Do not overwrite the root index with an older generated HTML build.

Updated directly from the tested `Testing/integer-runner-v2` build. JavaScript and simulated runtime tests passed prior to promotion; full live browser gameplay is not yet independently verified.
