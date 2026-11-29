// Focus ("deep work") detection from her own rhythm: keyboard/mouse activity and the kind of app in front.
// No window titles leave the PC; only the app name is matched here.
const WORK = /code|cursor|visual studio|idea|pycharm|webstorm|android studio|xcode|sublime|notepad\+\+|vim|terminal|powershell|cmd\.exe|windowsterminal|word|winword|excel|powerpnt|powerpoint|onenote|outlook|notion|obsidian|figma|photoshop|illustrator|premiere|after effects|blender|canva|docs|sheets|slides|acrobat|teams|zoom|meet|jira|confluence|linear|github|gitlab|postman|dbeaver|tableau|power ?bi|rstudio|matlab|unity|godot|claude/i;
const PLAY = /steam|epic games|roblox|minecraft|valorant|genshin|league of legends|netflix|youtube|spotify|prime video|disney|twitch|tiktok|instagram|facebook|whatsapp|telegram|line|discord|messenger|wechat/i;

export function createFocus({ startAfter = 180, endAfterIdle = 120 } = {}){
  let streak = 0, last = null, on = false;
  return {
    // call every few seconds: idle = seconds since last keyboard/mouse, app = active app name (and optional title for browsers)
    update({ idle, app = '', title = '', t = Date.now() }){
      const dt = last ? Math.min(30, (t - last) / 1000) : 0; last = t;
      const label = `${app} ${/chrome|edge|firefox|brave|opera|safari/i.test(app) ? title : ''}`;
      const work = WORK.test(label) && !PLAY.test(label), play = PLAY.test(label);
      if (idle >= endAfterIdle || play) streak = 0;
      else if (idle < 20) streak += dt;
      const was = on; on = streak >= startAfter && work && idle < endAfterIdle;
      return { on, changed: on !== was, streak: Math.round(streak) };
    },
    get on(){ return on; },
  };
}
