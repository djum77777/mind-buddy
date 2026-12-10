import sys, os
d=sys.argv[1]
def patch(p, pairs):
    p=os.path.join(d,p); s=open(p).read()
    for o,n in pairs:
        assert s.count(o)==1,(p,o[:70],s.count(o)); s=s.replace(o,n)
    open(p,'w').write(s)
lab=open(os.path.join(d,'_tmp_hs4','lab_food_v1.js')).read()
p=os.path.join(d,'renderer','costume-lab.js'); s=open(p).read()
if 'window.cutFood' not in s: k=s.rstrip().rindex('})();'); s=s[:k]+'\n'+lab+'\n})();\n'; open(p,'w').write(s)
patch('main.js',[
 ("!/^(costumes|accessories|layers|poses)\\/[a-z0-9-]+\\.png$/.test(f)","!/^(costumes|accessories|layers|poses|food)\\/[a-z0-9-]+\\.png$/.test(f)"),
 ("const timers = [];\napp.on(",
r'''// ---------- FOOD ART: painter.buddy draws each treat once (glossy 3D, like the buddy); until then the dish is an emoji ----------
const FOOD_ART = { apple: 'one shiny red apple with a small green leaf on its stem', cookie: 'one big round chocolate-chip cookie, golden brown',
  noodles: 'one bowl of steaming ramen noodles with a soft-boiled egg half and chopsticks resting on the bowl', boba: 'one cup of brown-sugar boba milk tea with a wide straw and dark tapioca pearls at the bottom' };
const FOOD_DIR = path.join(DIR, 'renderer', 'food'); mkdirSync(FOOD_DIR, { recursive: true });
const foodMessage = what => `[drawing job, not a chat] FOOD ICON: ${what}.
Our glossy 3D toy style with soft studio light (like the attached buddy picture), cute and appetising, seen from slightly above the front.
ONE item only, centred, filling about 70% of the square. No plate, no table, no hands, no face on the food, no text, no sparkles, no shadow on the background.
The item must have no magenta or hot pink in it.
Output: flat magenta #FF00FF background edge to edge, one square 1024 PNG attached.`;
let foodBusy = false;
async function drawFoodArt(){
  if (foodBusy || !E.DRAW_MIND_ID || labBusy || remakeBusy) return; const fa = settings.foodArt ||= {};
  const todo = Object.keys(FOOD_ART).find(id => !existsSync(path.join(FOOD_DIR, id + '.png')) && (fa[id]?.tries || 0) < 3 && Date.now() - (fa[id]?.at || 0) > 6 * 3600_000);
  if (!todo) return; foodBusy = true; fa[todo] = { tries: (fa[todo]?.tries || 0) + 1, at: Date.now() }; writeJson('settings', settings);
  try { log('🍎 asking painter.buddy to draw the', todo);
    const buf = await drawWithMind(foodMessage(FOOD_ART[todo]), 'buddy-food-artist', { refFile: 'reference.png' });
    const w = await labWindow(), u = await w.webContents.executeJavaScript(`cutFood(${JSON.stringify('data:image/png;base64,' + buf.toString('base64'))})`, true);
    writeFileSync(path.join(FOOD_DIR, todo + '.png'), Buffer.from(u.split(',')[1], 'base64')); log('🍎 food picture ready:', todo); toUI('food-art', { id: todo });
  } catch (e) { log('🍎 food picture failed:', todo, e.message); } finally { foodBusy = false; }
  setTimeout(() => drawFoodArt(), 5 * 60_000);                    // the next one in a few minutes (one at a time, never during a costume job)
}
const timers = [];
app.on('''),
 ("  startMemory();\n","  startMemory();\n  setTimeout(() => alive() && drawFoodArt(), 90_000); timers.push(setInterval(() => alive() && drawFoodArt(), 6 * 3600_000));\n"),
])
patch('preload.cjs',[
 ("tryCostume: on('try-costume'),","tryCostume: on('try-costume'), foodArt: on('food-art'),"),
])
patch('renderer/pet.js',[
 ("let food = null;",
  "let food = null;\n// painter.buddy's drawings of each treat (renderer/food/<id>.png), used instead of the emoji once they exist\n"
  "const FOOD_PICS = {}; function loadFoodPic(id){ B.art?.('food/' + id + '.png').then(u => { if (!u) return; const im = new Image(); im.onload = () => { FOOD_PICS[id] = im; }; im.src = u; }).catch(() => {}); }\n"
  "['apple', 'cookie', 'noodles', 'boba'].forEach(loadFoodPic); B.on?.foodArt?.(d => d?.id && loadFoodPic(d.id));"),
 ("  food = { ch: f[0], t0: now(), bites: full ? 1 : 3, full };","  food = { ch: f[0], id, t0: now(), bites: full ? 1 : 3, full };"),
 ("    cx.font = `${Math.round(sz)}px \"Segoe UI Emoji\",system-ui`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(food.ch, fx + wob, fy - 4 + (1 - left) * 10);",
  "    const pic = FOOD_PICS[food.id];\n"
  "    if (pic) { const s2 = sz * 1.35; cx.drawImage(pic, fx + wob - s2 / 2, fy - 4 + (1 - left) * 10 - s2 / 2 - 6, s2, s2); }\n"
  "    else { cx.font = `${Math.round(sz)}px \"Segoe UI Emoji\",system-ui`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(food.ch, fx + wob, fy - 4 + (1 - left) * 10); }"),
])
