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
Themes: the button under the toggle reads "New Theme" on the Default theme (starts a fresh custom theme) and "Reset to Original" on a Custom theme (back to the page's own colours; your colours are kept). In a custom theme, change Background / Text / Accent, name it and Save. Saved themes can be applied, edited or deleted, and "Customize these colours" starts from any built-in theme.
Remembered between sessions (extension storage, same on every site): your name and your theme settings (theme in use, My colours, saved themes) only. Font, sizes, toggles, speed, layout etc. start from their defaults each time. The one other stored value is the ad-block on/off flag (`lumicat-block`), which blocker.js reads on every page.

Before publishing to Firefox, change GECKO_ID in tools/pack.py.
