# Lumicat

    tools/make_icons.py   rebuild extension/icons from tools/icon-source.jpg (needs Pillow)
    tools/pack.py         check the manifest and build dist/lumicat-chrome.zip + dist/lumicat-firefox.zip

Code lives in extension/ and works in every browser: scripts use `globalThis.browser ?? globalThis.chrome`.
extension/manifest.json is the Chrome manifest; pack.py derives the Firefox one (event-page background + gecko id).

## Try it
- Chrome / Edge / Brave: chrome://extensions -> Developer mode -> Load unpacked -> extension/
- Firefox: about:debugging#/runtime/this-firefox -> Load Temporary Add-on -> pick manifest.json inside an
  unzipped dist/lumicat-firefox.zip  (or: npx web-ext run --source-dir <unzipped folder>)
- Safari (Mac + Xcode): xcrun safari-web-extension-converter extension/

Panel: drag any corner to resize (min 300x360, stays inside the window). Changing speed while reading carries on from the same word.
Theme: "Default theme" leaves the page's own colours alone (font, size, spacing, layout still apply); "Custom theme" recolours the page. Custom colours are kept when switching or resetting.

Before publishing to Firefox, change GECKO_ID in tools/pack.py.
