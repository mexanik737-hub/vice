#!/usr/bin/env python3
"""Build the offline HTML by injecting progressive Russian DOM text substitutions."""
from __future__ import annotations
import html as html_lib
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'upstream/original/viceburg_mod_clean.html'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'android/app/src/main/assets/game/index.html'
catalog = ROOT / 'localization/catalog/ru.json'
html = source.read_text(encoding='utf-8')
overrides = ROOT / 'upstream/overrides'
for passage_file in sorted(overrides.glob('*.twee')):
    passage_name = passage_file.stem
    pattern = re.compile(
        r'(<tw-passagedata\b(?=[^>]*\bname="' + re.escape(passage_name) + r'")[^>]*>)'
        r'(.*?)'
        r'(</tw-passagedata>)',
        re.DOTALL,
    )
    matches = list(pattern.finditer(html))
    if len(matches) != 1:
        raise SystemExit(f'Expected one source passage named {passage_name}; found {len(matches)}')
    passage_body = html_lib.escape(passage_file.read_text(encoding='utf-8').strip(), quote=False)
    html = pattern.sub(lambda match: match.group(1) + passage_body + match.group(3), html, count=1)

custom_css = ROOT / 'upstream/overrides/custom-ui.css'
if custom_css.is_file() and 'id="viceburg-custom-ui"' not in html:
    head = '</head>'
    if head not in html:
        raise SystemExit('Expected closing </head> not found')
    style = '<style id="viceburg-custom-ui">\n' + custom_css.read_text(encoding='utf-8') + '\n</style>\n'
    html = html.replace(head, style + head, 1)

passage_dir = ROOT / 'upstream/passages'
if passage_dir.is_dir():
    existing_names = set(re.findall(r'<tw-passagedata\b[^>]*\bname="([^"]+)"', html))
    pid_values = [int(value) for value in re.findall(r'<tw-passagedata\b[^>]*\bpid="(\d+)"', html)]
    next_pid = max(pid_values, default=0) + 1
    appended = []
    for passage_file in sorted(passage_dir.glob('*.twee')):
        passage_name = passage_file.stem
        if passage_name in existing_names:
            raise SystemExit(f'New passage name already exists in source: {passage_name}')
        body = html_lib.escape(passage_file.read_text(encoding='utf-8').strip(), quote=False)
        appended.append(
            f'<tw-passagedata pid="{next_pid}" name="{passage_name}" tags="" position="0,0" size="100,100">{body}</tw-passagedata>'
        )
        existing_names.add(passage_name)
        next_pid += 1
    if appended:
        marker = '</tw-storydata>'
        if marker not in html:
            raise SystemExit('Expected closing </tw-storydata> not found')
        html = html.replace(marker, '\n' + '\n'.join(appended) + '\n' + marker, 1)

# SexPose's original arousal rules only increase the dominant partner when
# their anatomy matches a limited set of poses. Ensure the player also gains
# arousal during a sex turn when those legacy rules only increased the NPC.
sex_pose_pattern = re.compile(
    r'(<tw-passagedata\b(?=[^>]*\bname="SexPose")[^>]*>)(.*?)(</tw-passagedata>)',
    re.DOTALL,
)
sex_pose_matches = list(sex_pose_pattern.finditer(html))
if len(sex_pose_matches) != 1:
    raise SystemExit(f'Expected one SexPose passage; found {len(sex_pose_matches)}')
sex_pose_body = sex_pose_matches[0].group(2)
pose_start = '&lt;&lt;include &quot;StretcHole&quot;&gt;&gt;'
phase_marker = '/* Render phase bar AFTER horny increments'
if sex_pose_body.count(pose_start) != 1 or sex_pose_body.count(phase_marker) != 1:
    raise SystemExit('SexPose passage no longer matches the expected arousal insertion points')
sex_pose_body = sex_pose_body.replace(
    pose_start,
    pose_start + '\n&lt;&lt;set _playerHornyAtPoseStart = getHornyVal($player.status.horny)&gt;&gt;',
    1,
)
sex_pose_body = sex_pose_body.replace(
    phase_marker,
    '&lt;&lt;if getHornyVal($player.status.horny) &lt;= _playerHornyAtPoseStart&gt;&gt;\n'
    '    &lt;&lt;run safeIncreaseHorny($player.status.horny, Random(10, 25))&gt;&gt;\n'
    '&lt;&lt;/if&gt;&gt;\n\n' + phase_marker,
    1,
)
html = sex_pose_pattern.sub(lambda match: match.group(1) + sex_pose_body + match.group(3), html, count=1)

# SugarCube's TwineScript expression parser does not accept the bare State
# global in <<set>>/<<if>> expressions. Keep State references inside JavaScript
# macros intact, and qualify references in expression macros explicitly.
def qualify_twinescript_state(match: re.Match[str]) -> str:
    return match.group(0).replace('State.variables', 'SugarCube.State.variables')

html = re.sub(
    r'<<(?:set|if|elseif|switch|for|link|button)\b[^>]*>>',
    qualify_twinescript_state,
    html,
)

life_module = ROOT / 'upstream/modules/player-life.js'
if life_module.is_file() and 'id="viceburg-player-life"' not in html:
    marker = '</body>'
    if marker not in html:
        raise SystemExit('Expected closing </body> not found')
    module = '<script id="viceburg-player-life">\n' + life_module.read_text(encoding='utf-8') + '\n</script>\n'
    html = html.replace(marker, module + marker, 1)

module_dir = ROOT / 'upstream/modules'
for module_file in sorted(module_dir.glob('*.js')) if module_dir.is_dir() else []:
    if module_file == life_module:
        continue
    module_id = 'viceburg-module-' + re.sub(r'[^a-z0-9-]', '-', module_file.stem.lower())
    if f'id="{module_id}"' in html:
        continue
    marker = '</body>'
    if marker not in html:
        raise SystemExit('Expected closing </body> not found')
    module = f'<script id="{module_id}">\n' + module_file.read_text(encoding='utf-8') + '\n</script>\n'
    html = html.replace(marker, module + marker, 1)

widget_dir = ROOT / 'upstream/widgets'
widget_files = sorted(widget_dir.glob('*.twee')) if widget_dir.is_dir() else []
if widget_files:
    passage_pattern = re.compile(
        r'(<tw-passagedata\b(?=[^>]*\bname="Widgets")[^>]*>)(.*?)(</tw-passagedata>)',
        re.DOTALL,
    )
    passage_matches = list(passage_pattern.finditer(html))
    if len(passage_matches) != 1:
        raise SystemExit(f'Expected one Widgets passage for widget overrides; found {len(passage_matches)}')
    widget_body = html_lib.unescape(passage_matches[0].group(2))
    for widget_file in widget_files:
        widget_name = widget_file.stem
        pattern = re.compile(
            r'<<widget\s+["\']' + re.escape(widget_name) + r'["\']\s*>>.*?<</widget>>',
            re.DOTALL,
        )
        matches = list(pattern.finditer(widget_body))
        if len(matches) != 1:
            raise SystemExit(f'Expected one Widgets macro named {widget_name}; found {len(matches)}')
        replacement = widget_file.read_text(encoding='utf-8').strip()
        widget_body = pattern.sub(lambda _: replacement, widget_body, count=1)
    escaped_widget_body = html_lib.escape(widget_body, quote=False)
    html = passage_pattern.sub(lambda match: match.group(1) + escaped_widget_body + match.group(3), html, count=1)

data = json.loads(catalog.read_text(encoding='utf-8'))
mapping = json.dumps(data.get('phrases', {}), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
templates = json.dumps(data.get('templates', []), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
scoped = json.dumps(data.get('scoped', []), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
script = r'''<script id="viceburg-ru-layer">
(()=>{'use strict';const map=__PHRASES__,templates=__TEMPLATES__,scoped=__SCOPED__;
const skip='SCRIPT,STYLE,TEXTAREA,CODE,PRE,TW-STORYDATA,TW-PASSAGEDATA,#store-area';
const compiled=templates.map(t=>{const keys=[];const parts=t.source.split(/(\{\{[A-Za-z0-9_]+\}\})/);const pattern=parts.map(p=>{if(/^\{\{[A-Za-z0-9_]+\}\}$/.test(p)){keys.push(p.slice(2,-2));return '([\\s\\S]+?)';}return p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}).join('');return {t,re:new RegExp('^'+pattern+'$'),keys};});
const fragments=Object.entries(map).filter(([source])=>source.length>=24).sort((a,b)=>b[0].length-a[0].length).map(([source,target])=>{const escaped=source.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+');return {target,re:new RegExp('(^|[^A-Za-z])('+escaped+')(?=$|[^A-Za-z])','g')};});
function translated(value,element=null){if(element)for(const item of scoped)if(item.source===value&&element.closest(item.selector))return item.target;if(Object.prototype.hasOwnProperty.call(map,value))return map[value];for(const {t,re,keys} of compiled){const m=value.match(re);if(!m)continue;let out=t.target;keys.forEach((k,i)=>{const raw=m[i+1],value=t.values&&t.values[k]&&Object.prototype.hasOwnProperty.call(t.values[k],raw)?t.values[k][raw]:raw;out=out.replaceAll('{{'+k+'}}',value);});return out;}let out=value,changed=false;for(const f of fragments){const next=out.replace(f.re,(_,before)=>{changed=true;return before+f.target;});out=next;}return changed?out:null;}
function translateText(node){const p=node.parentElement;if(!p||p.closest(skip))return;const raw=node.nodeValue,trimmed=raw.trim();if(!trimmed)return;const result=translated(trimmed,p);if(result===null||result===trimmed)return;const start=raw.indexOf(trimmed),end=start+trimmed.length;node.nodeValue=raw.slice(0,start)+result+raw.slice(end);}
const importMarker='__viceburg_import_pending';if(localStorage.getItem(importMarker)==='1'){localStorage.removeItem(importMarker);document.addEventListener(':storyready',()=>{setTimeout(()=>{try{const sugar=window.SugarCube,save=sugar&&sugar.Save,engine=sugar&&sugar.Engine,auto=save&&save.browser&&save.browser.auto;if(!auto||!auto.has(0))return;Promise.resolve(auto.load(0)).then(()=>{if(engine&&typeof engine.show==='function')engine.show();}).catch(()=>{});}catch(_){}},0);},{once:true});}
function translate(root){if(!root||root.nodeType!==Node.ELEMENT_NODE||root.closest(skip))return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))translateText(n);if(root.matches('[placeholder],[title],[alt],[aria-label],[data-faq-label]'))translateAttributes(root);for(const element of root.querySelectorAll('[placeholder],[title],[alt],[aria-label],[data-faq-label]'))translateAttributes(element);}
function translateAttributes(element){for(const a of ['placeholder','title','alt','aria-label','data-faq-label']){const v=element.getAttribute(a);if(v){const result=translated(v,element);if(result!==null)element.setAttribute(a,result);}}}
// Never traverse the embedded Twine source at startup: it contains the entire game and is hidden.
for(const root of document.querySelectorAll('#passages,#ui-bar,#ui-dialog'))translate(root);
const pending=new Set();let frame=0;function flush(){frame=0;const batch=Array.from(pending);pending.clear();for(const item of batch){if(item.nodeType===Node.TEXT_NODE)translateText(item);else translate(item);}}
new MutationObserver(records=>{for(const r of records){if(r.type==='characterData')pending.add(r.target);else for(const n of r.addedNodes)if(n.nodeType===Node.ELEMENT_NODE||n.nodeType===Node.TEXT_NODE)pending.add(n);}if(pending.size&&!frame)frame=requestAnimationFrame(flush);}).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
})();
</script>'''.replace('__PHRASES__', mapping).replace('__TEMPLATES__', templates).replace('__SCOPED__', scoped)
if 'id="viceburg-ru-layer"' not in html:
 marker='</body>'
 if marker not in html: raise SystemExit('Expected closing </body> not found')
 html=html.replace(marker,script+'\n'+marker,1)
tools_script = r'''<script id="viceburg-android-tools">
(()=>{'use strict';
const cheat=/cheat|чит|character.?editor|character.{0,12}modif|редактор персонажа/i;
const style=document.createElement('style');
style.textContent='.vb-app-tools{box-sizing:border-box;width:min(100% - 24px,560px);margin:18px auto 24px;padding:12px;border:1px solid rgba(247,174,59,.58);border-radius:16px;background:linear-gradient(145deg,rgba(35,32,52,.97),rgba(20,19,29,.97));box-shadow:0 8px 26px rgba(0,0,0,.3);color:#f8f4ed;font:14px/1.35 system-ui,sans-serif}'+
'.vb-app-tools *{box-sizing:border-box}'+
'.vb-app-tools__toggle{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:8px 10px;border:0;border-radius:11px;background:transparent;color:inherit;text-align:left;font:inherit;font-weight:700;cursor:pointer}'+
'.vb-app-tools__brand{color:#f7ae3b;font-size:11px;letter-spacing:.08em}'+
'.vb-app-tools__title{flex:1}'+
'.vb-app-tools__status{color:#c5bdc8;font-size:12px;font-weight:500}'+
'.vb-app-tools__chevron{color:#f7ae3b;font-size:18px}'+
'.vb-app-tools__actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-top:10px}'+
'.vb-app-tools__actions[hidden]{display:none}'+
'.vb-app-tools__action{min-height:42px;padding:8px 10px;border:1px solid rgba(247,174,59,.42);border-radius:10px;background:rgba(247,174,59,.11);color:#fff;font:inherit;font-weight:600;cursor:pointer}'+
'.vb-app-tools__action:active{background:rgba(247,174,59,.26)}'+
'@media(max-width:420px){.vb-app-tools__actions{grid-template-columns:1fr}}';
document.head.appendChild(style);
const panel=document.createElement('section');
panel.className='vb-app-tools';
panel.setAttribute('aria-label','Инструменты приложения Viceburg');
panel.innerHTML='<button type="button" class="vb-app-tools__toggle" aria-expanded="false"><span class="vb-app-tools__brand">VICEBURG</span><span class="vb-app-tools__title">Файлы и сохранения</span><span class="vb-app-tools__status" aria-live="polite"></span><span class="vb-app-tools__chevron" aria-hidden="true">⌄</span></button><div class="vb-app-tools__actions" hidden><button type="button" class="vb-app-tools__action" data-vb-action="media">Папка Media</button><button type="button" class="vb-app-tools__action" data-vb-action="export">Экспорт</button><button type="button" class="vb-app-tools__action" data-vb-action="import">Импорт</button></div>';
const toggle=panel.querySelector('.vb-app-tools__toggle');
const actions=panel.querySelector('.vb-app-tools__actions');
const status=panel.querySelector('.vb-app-tools__status');
function updateStatus(){const value=window.ViceburgAndroid?window.ViceburgAndroid.mediaStatus():'Доступно в приложении';if(status.textContent!==value)status.textContent=value;}
function visible(el){return !!el&&el.getClientRects().length>0;}
function passageInfo(){
 const node=document.querySelector('#passages .passage:last-child');
 const state=window.SugarCube&&window.SugarCube.State?window.SugarCube.State:window.State;
 const name=state&&state.passage?String(state.passage):String(node&&(node.getAttribute('data-passage')||node.id)||'').replace(/^passage-/i,'');
 return {node,name};
}
function findTarget(){
 const {node,name}=passageInfo();
 const surfaces=document.querySelectorAll('#ui-dialog-body,[role="dialog"],[class*="modal"],[id*="modal"],[class*="editor"],[id*="editor"]');
 for(const surface of surfaces){
  if(!visible(surface))continue;
  const heading=surface.querySelector('h1,h2,h3,[role="heading"],.title');
  const title=heading?heading.textContent:'';
  const label=surface.getAttribute('aria-label')||surface.getAttribute('data-passage')||'';
  if(cheat.test((title||'')+' '+label+' '+(surface.textContent||'')))return surface;
 }
 if(cheat.test(name))return node;
 if(/^start$/i.test(name))return node;
 return null;
}
function refresh(){
 const target=findTarget();
 if(!target){panel.remove();return;}
 if(panel.parentElement!==target)target.appendChild(panel);
 updateStatus();
}
toggle.addEventListener('click',()=>{const expanded=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!expanded));actions.hidden=expanded;});
panel.addEventListener('click',event=>{
 const button=event.target.closest('[data-vb-action]');
 if(!button)return;
 const bridge=window.ViceburgAndroid;
 if(!bridge){status.textContent='Откройте экран в APK';return;}
 const action=button.getAttribute('data-vb-action');
 if(action==='media')bridge.selectMedia();
 if(action==='export')bridge.requestExportSave();
 if(action==='import')bridge.requestImportSave();
});
function refreshMediaElements(){
 const stamp=Date.now();
 const fresh=(value)=>{if(!value)return value;try{const url=new URL(value,document.baseURI);if(url.origin!==location.origin||!/(?:^|\/)Media\//i.test(url.pathname))return value;url.searchParams.set('__vb_media_retry',String(stamp));return url.href;}catch(_){return value;}};
 for(const element of document.querySelectorAll('img[src],video[src],audio[src],source[src]')){const current=element.getAttribute('src'),next=fresh(current);if(next!==current)element.setAttribute('src',next);}
 for(const element of document.querySelectorAll('img[srcset],source[srcset]')){const current=element.getAttribute('srcset');if(current){const next=current.split(',').map(part=>{const match=part.trim().match(/^(\S+)(\s+.*)?$/);return match?fresh(match[1])+(match[2]||''):part;}).join(', ');if(next!==current)element.setAttribute('srcset',next);}}
 const updateStyle=style=>{if(!style)return;for(const property of ['background','background-image','mask-image','-webkit-mask-image']){const value=style.getPropertyValue(property);if(!value||!value.includes('url('))continue;const next=value.replace(/url\((['"]?)(.*?)\1\)/gi,(all,quote,url)=>{const changed=fresh(url);return changed===url?all:'url('+quote+changed+quote+')';});if(next!==value)style.setProperty(property,next,style.getPropertyPriority(property));}};
 for(const element of document.querySelectorAll('[style]'))updateStyle(element.style);
 const visit=rules=>{for(const rule of rules){if(rule.style)updateStyle(rule.style);if(rule.cssRules)try{visit(rule.cssRules);}catch(_){}}};
 for(const sheet of document.styleSheets)try{visit(sheet.cssRules);}catch(_){}
 for(const element of document.querySelectorAll('video,audio'))try{element.load();}catch(_){}
}
window.addEventListener('viceburg-media-change',()=>{refreshMediaElements();updateStatus();});
document.addEventListener(':passageend',refresh);
document.addEventListener(':dialogopen',refresh);
document.addEventListener(':dialogclose',refresh);
new MutationObserver(()=>{if(!window.__vbToolsRefreshQueued){window.__vbToolsRefreshQueued=true;requestAnimationFrame(()=>{window.__vbToolsRefreshQueued=false;refresh();});}}).observe(document.body,{subtree:true,childList:true,characterData:true});
refresh();
})();</script>'''
if 'id="viceburg-android-tools"' not in html:
 marker='</body>'
 if marker not in html: raise SystemExit('Expected closing </body> not found')
 html=html.replace(marker,tools_script+'\n'+marker,1)
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(html,encoding='utf-8')
print(f'Built {out} ({out.stat().st_size} bytes), {len(data.get("phrases",{}))} exact phrase substitutions')
