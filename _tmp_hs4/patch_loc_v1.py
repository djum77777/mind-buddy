import sys, os
d=sys.argv[1]; p=os.path.join(d,'main.js'); s=open(p).read()
o="researchPrompt(full, { now: new Date(), city: settings.weather?.city || '' })"
assert s.count(o)==1
s=s.replace(o,"researchPrompt(full, { now: new Date(), city: settings.weather?.city || '', country: settings.weather?.country || '', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || '' })")
open(p,'w').write(s)
p=os.path.join(d,'research-mind-instructions.md'); s=open(p).read()
o="1. Search the web for live, current information. Prefer official sites (airlines, hotels, shops) and well-known booking or comparison sites."
if o in s: s=s.replace(o,"1. Search the web for live, current information, as someone in her country would. Prefer official sites (airlines, hotels, shops) and the booking sites people in her region use (each request says where she is, her currency and which sites to check first), then well-known international comparison sites."); open(p,'w').write(s)
