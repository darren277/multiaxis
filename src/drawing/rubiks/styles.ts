export const styles = `
body:has(.cube-ui) header{gap:8px;height:auto;min-height:56px;flex-wrap:wrap;padding:8px 16px}
body:has(.cube-ui) header h2{margin:0 12px 0 0}
body:has(.cube-ui) header select{max-width:40vw}
body:has(.cube-ui) main.threejs{min-height:390px}
.threejs-container:has(.cube-ui){flex:1;min-height:0}
#c:has(.cube-ui){height:100%!important;overflow:hidden}
#c:has(.cube-ui) canvas{position:absolute!important;inset:0}
#c:has(.cube-ui) ~ #ui-container{display:none}
@media(max-width:600px){
body:has(.cube-ui) header{font-size:12px;padding:6px;gap:5px}
body:has(.cube-ui) header h2,body:has(.cube-ui) header label{display:none}
body:has(.cube-ui) header select{max-width:46vw}
}
.cube-ui{position:absolute;inset:0;pointer-events:none;z-index:5;color:#f4f8ff;font:14px/1.45 system-ui,sans-serif;--line:#374456;--accent:#76e4cb;--panel:#1b2533;color-scheme:dark}
.cube-ui *{box-sizing:border-box}
.cube-ui [hidden]{display:none!important}
.cube-ui button,.cube-ui input,.cube-ui select{font:inherit;font-weight:550;color:inherit;border:1px solid var(--line);border-radius:8px;background:#273345;padding:5px 11px;min-height:34px;cursor:pointer;white-space:nowrap}
.cube-ui button:disabled{opacity:.48;cursor:default}
.cube-ui button:hover:enabled,.cube-ui button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
.cube-ui button:focus-visible,.cube-ui input:focus-visible,.cube-ui select:focus-visible{outline:2px solid var(--accent)}
.cube-ui button.accent,.cube-ui button.selected{background:var(--accent);border-color:transparent;color:#10222b}
.cube-ui button.accent:hover:enabled,.cube-ui button.selected:hover{background:#a7ffed;color:#10222b}
.cube-ui .cube-top,.cube-ui .cube-tools,.cube-ui form,.cube-ui .cube-line,.cube-ui .cube-transport,.cube-ui .cube-track{display:flex;align-items:center;gap:7px}
.cube-top{position:absolute;top:12px;left:16px;right:16px}
.cube-top button,.cube-dock,.cube-help{pointer-events:auto}
.cube-status{margin-right:auto;letter-spacing:.08em;text-transform:uppercase;font-size:11px;font-weight:700;color:var(--accent)}
.cube-help,.cube-dock{background:var(--panel);border:1px solid var(--line);border-radius:16px;box-shadow:0 8px 28px #05091255;padding:12px 16px}
.cube-help{position:absolute;right:12px;top:54px;z-index:2;max-height:calc(100% - 64px);overflow:auto;width:min(340px,94%);color:#c8d5e7}
.cube-help strong{display:block;color:var(--accent);margin:7px 0 2px}
.cube-dock{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);width:min(620px,96%)}
.cube-tools button:nth-child(4){margin-left:auto}
.cube-ui .cube-tools{flex-wrap:wrap}
.guided form,.guided .cube-info,.guided button[data-action=repeat],.guided .cube-cue{display:none}
.guide-bar,.guide-formula,.guide-step{display:flex;align-items:center;gap:8px}
.guide-bar select:nth-child(2){flex:1;min-width:0}
.guide-goal{margin:8px 0;color:#e2eaf6;min-height:42px}
.guide-why{font-weight:600;color:var(--accent);min-height:40px}
.guide-step{background:#101925;border-radius:8px;padding:6px 9px;min-height:54px;gap:12px}
.guide-step b{color:#ffcf84;min-width:108px}
.guide-formula{height:33px;justify-content:center;gap:4px;font:600 14px monospace}
.guide-formula span{padding:2px 5px}
.guide-formula .now{color:#081421;background:var(--accent);border-radius:4px}
.cube-guide details{color:#c3d2e6;font-size:13px;max-height:130px;overflow:auto}
.cube-guide summary{cursor:pointer}
.cube-guide details div{margin-bottom:9px}
.guided .cube-line{margin:6px 0}
.guided .cube-transport button[data-action=next]{min-width:99px}
@media(max-width:540px){
.guide-bar{gap:3px}
.guide-bar select{min-width:0;max-width:54%}
.guide-step b{min-width:70px}
.guide-goal,.guide-why{min-height:36px;margin:4px 0}
.guide-formula{gap:2px;font-size:12px}
.guide-formula span{padding:2px 4px}
.guided .cube-transport button[data-action=next]{min-width:72px}
}
@media(max-height:640px){
.guide-goal,.guide-why,.guide-step{min-height:0;margin:4px 0}
.guided .cube-line{display:none}
.cube-guide{max-height:34vh;overflow:auto}
.guided .cube-transport{margin-top:5px}
}
.cube-ui form{margin:10px 0 6px}
.cube-ui input{flex:1;min-width:0;background:#111a26;cursor:text;font-family:ui-monospace,Consolas,monospace;letter-spacing:.04em}
.cube-line{min-height:32px}
.cube-cue{margin-left:auto;white-space:nowrap;color:var(--accent);font:600 12px system-ui}
.cube-count{font-size:12px;color:#afbed3;min-width:54px;white-space:nowrap;font-variant-numeric:tabular-nums}
.cube-track{overflow-x:auto;position:relative;scrollbar-width:thin}
.cube-track button{font:600 14px ui-monospace,monospace;padding:3px 8px;min-height:27px}
.cube-track button.done{color:#94aecc;background:transparent}
.cube-info{color:#bccbe0;font-size:13px;min-height:23px;margin:3px 0 5px;overflow-wrap:anywhere;max-height:65px;overflow:auto}
.cube-transport{justify-content:center}
.cube-transport button.accent{min-width:86px}
@media(max-width:360px){.cube-status{display:none}}
@media(max-width:540px),(max-height:640px){
body:has(.cube-ui) header{gap:8px;height:auto;min-height:56px;flex-wrap:wrap;padding:8px 16px}
body:has(.cube-ui) header h2{margin:0 12px 0 0}
body:has(.cube-ui) header select{max-width:40vw}
body:has(.cube-ui) main.threejs{min-height:390px}
.threejs-container:has(.cube-ui){flex:1;min-height:0}
#c:has(.cube-ui){height:100%!important;overflow:hidden}
#c:has(.cube-ui) canvas{position:absolute!important;inset:0}
#c:has(.cube-ui) ~ #ui-container{display:none}
@media(max-width:600px){
body:has(.cube-ui) header{font-size:12px;padding:6px;gap:5px}
body:has(.cube-ui) header h2,body:has(.cube-ui) header label{display:none}
body:has(.cube-ui) header select{max-width:46vw}
}
.cube-ui{font-size:12px}
.cube-ui button,.cube-ui select,.cube-ui input{padding:4px 6px;min-height:30px}
.cube-top{top:5px;left:9px;right:9px}
.cube-dock{padding:7px;bottom:5px;border-radius:12px}
.cube-ui .cube-tools,.cube-ui .cube-transport{gap:4px;flex-wrap:wrap}
.cube-ui form{margin:5px 0 3px}
.cube-info{font-size:12px;margin:1px 0 3px;min-height:18px}
.cube-transport button.accent{min-width:60px}
}
`
