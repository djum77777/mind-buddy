// the BIG kiss: the buddy zooms up from where it sits, squishes against the whole screen, MUAAACH, and pops back
(() => {
const q = new URLSearchParams(location.search), bx = Number(q.get('bx')) || innerWidth * .8, by = Number(q.get('by')) || innerHeight * .8, quiet = q.get('quiet') === '1';
const k = document.getElementById('k');
k.style.setProperty('--fx', `calc(-50% + ${bx - innerWidth / 2}px)`); k.style.setProperty('--fy', `calc(-50% + ${by - innerHeight / 2}px)`);
function smooch(){ if (quiet) return; try { const ac = new AudioContext(), t = ac.currentTime, out = ac.createGain(); out.gain.value = .9; out.connect(ac.destination);
    // the long squeaky "muuu…" then the pop "…ach!"
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(950, t + .55);
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2400, t + .55); f.Q.value = 5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .08); g.gain.setValueAtTime(.5, t + .5); g.gain.linearRampToValueAtTime(0, t + .58); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + .6);
    const p = ac.createOscillator(), pg = ac.createGain(); p.type = 'sine'; p.frequency.setValueAtTime(1500, t + .6); p.frequency.exponentialRampToValueAtTime(180, t + .78);
    pg.gain.setValueAtTime(0, t + .59); pg.gain.linearRampToValueAtTime(1, t + .61); pg.gain.exponentialRampToValueAtTime(.001, t + .85); p.connect(pg); pg.connect(out); p.start(t + .59); p.stop(t + .9);
    const n = ac.createBufferSource(), b = ac.createBuffer(1, 4410, 44100), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const ng = ac.createGain(); ng.gain.value = .5; n.buffer = b; n.connect(ng); ng.connect(out); n.start(t + .6);
  } catch (_) {} }
function hearts(){ for (let i = 0; i < 26; i++) setTimeout(() => { const h = document.createElement('div'); h.className = 'h'; h.textContent = ['💖', '💗', '💕', '😘', '💋'][i % 5];
    const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 45; h.style.left = '48%'; h.style.top = '52%';
    h.style.setProperty('--dx', Math.cos(a) * r + 'vmin'); h.style.setProperty('--dy', Math.sin(a) * r + 'vmin'); h.style.setProperty('--r', (Math.random() * 80 - 40) + 'deg');
    document.body.appendChild(h); setTimeout(() => h.remove(), 2000); }, i * 35); }
k.onload = () => { k.classList.add('go'); document.getElementById('fog').classList.add('go'); setTimeout(smooch, 500); setTimeout(hearts, 1150); };
if (k.complete) k.onload();
})();
