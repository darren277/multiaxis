export const styles = `
body:has(.chess-ui) header{gap:8px;height:auto;min-height:52px;flex-wrap:wrap;padding:8px 16px}
body:has(.chess-ui) header h2{margin:0 12px 0 0}
body:has(.chess-ui) main.threejs{min-height:410px}
.threejs-container:has(.chess-ui){flex:1;min-height:0}
#c:has(.chess-ui){height:100%!important;overflow:hidden}
#c:has(.chess-ui) canvas{position:absolute!important;inset:0}
#c:has(.chess-ui) ~ #ui-container{display:none}
.chess-ui{position:absolute;inset:0;z-index:5;pointer-events:none;color:#f8f4ea;font:14px/1.4 system-ui,sans-serif}
.chess-ui *{box-sizing:border-box}
.chess-top,.chess-ui form{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.chess-top{position:absolute;top:12px;left:16px;right:16px}
.chess-top strong{margin-right:auto;font-size:16px}
.chess-top strong:before{content:"";display:inline-block;border-radius:50%;width:12px;height:12px;border:1px solid #e6dac0;background:#fff6df;margin-right:9px;vertical-align:middle}
.chess-top .b:before{background:#243144}
.chess-panel,.chess-ui dialog{pointer-events:auto;background:#1a2735;border:1px solid #3b4c5b;color:inherit;border-radius:15px;padding:12px 16px}
.chess-panel{position:absolute;width:min(540px,96%);bottom:10px;left:50%;transform:translateX(-50%)}
.chess-ui dialog::backdrop{background:#07101aaa}
.chess-ui dialog h3{margin:0 0 12px}
.chess-ui button,.chess-ui input{pointer-events:auto;cursor:pointer;background:#25374a;color:inherit;border:1px solid #425367;padding:6px 11px;border-radius:8px;font:inherit;font-weight:550;min-height:34px}
.chess-ui input{background:#0e1925;cursor:text;flex:1;min-width:72px;width:90px;color-scheme:dark}
.chess-ui button:disabled{opacity:.45;cursor:default}
.chess-ui button:enabled:hover{border-color:#e9c784}
.chess-ui .primary{background:#f4d399;color:#1a2231}
.chess-log{overflow-x:auto;white-space:pre;scrollbar-width:thin;font:14px/1.55 ui-monospace,monospace;color:#f2d6a5;margin-bottom:8px}
.chess-hint{font-size:13px;margin-top:7px;color:#c4d3df}
@media(max-width:540px){
body:has(.chess-ui) header{padding:4px 8px}
body:has(.chess-ui) header h2,body:has(.chess-ui) header label{display:none}
body:has(.chess-ui) header select{max-width:45vw}
.chess-ui,.chess-hint{font-size:12px}
.chess-panel{padding:8px}
.chess-top{left:8px;right:8px;top:6px}
.chess-top strong{font-size:13px}
.chess-top,.chess-ui form{gap:4px}
.chess-ui button,.chess-ui input{padding:5px 6px}
}
`
