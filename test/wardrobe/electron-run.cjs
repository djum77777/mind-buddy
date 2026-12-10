// Runs the wardrobe test set inside a hidden app window (the cutting code needs a real browser canvas).
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const approve = process.argv.includes('--approve');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  let code = 1;
  try {
    const w = new BrowserWindow({ show: false, width: 640, height: 480, webPreferences: { webSecurity: false, offscreen: true, backgroundThrottling: false } });
    await w.loadFile(path.join(__dirname, 'run.html'));
    const res = await w.webContents.executeJavaScript(`runWardrobe({ update: ${approve} })`, true);
    let bad = 0;
    for (const r of res){
      if (approve){ for (const [k, u] of Object.entries(r.pics || {})) fs.writeFileSync(path.join(__dirname, 'expected', `${r.id}-${k}.png`), Buffer.from(u.split(',')[1], 'base64'));
        if (r.facts) fs.writeFileSync(path.join(__dirname, 'expected', `${r.id}.json`), JSON.stringify(r.facts, null, 1));
        console.log(r.error ? `  ✗ ${r.id}: ${r.error}` : `  ✓ ${r.id}: approved as it looks now`); if (r.error) bad++; continue; }
      let was = null; try { was = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected', `${r.id}.json`), 'utf8')); } catch (_) {}
      const why = await w.webContents.executeJavaScript(`judge(${JSON.stringify({ ...r, pics: undefined })}, ${JSON.stringify(was)})`);
      if (why.length){ bad++; console.log(`  ✗ ${r.id}: ${why.join('; ')}`);
        for (const [k, u] of Object.entries(r.pics || {})) { fs.mkdirSync(path.join(__dirname, 'failed'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'failed', `${r.id}-${k}.png`), Buffer.from(u.split(',')[1], 'base64')); } }
      else console.log(`  ✓ ${r.id} (${r.route}): same as approved` + (r.facts.match ? `, lines up (${r.facts.match})` : '') + (r.facts.itemPx ? `, item ${r.facts.itemPx}px` : ''));
    }
    console.log(bad ? `\n${bad} wardrobe check(s) FAILED: see test/wardrobe/failed/` : `\nAll ${res.length} wardrobe checks passed.`);
    code = bad ? 1 : 0;
  } catch (e) { console.log('wardrobe checks could not run:', e.message); code = 1; }
  app.exit(code);
});
