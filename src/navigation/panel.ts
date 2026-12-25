export function createPanel(canvas: HTMLCanvasElement, walking: boolean) {
    const panel = document.createElement('aside')
    panel.id = 'nav-editor'
    panel.setAttribute('aria-label', 'Navigation editor')
    panel.innerHTML = `
<style>
#nav-editor{position:absolute;z-index:10001;right:12px;top:12px;width:min(300px,calc(100% - 24px));max-height:min(calc(100% - 24px),calc(100dvh - 90px));overflow:auto;overscroll-behavior:contain;background:#101e30f7;color:#edf6ff;border:1px solid #51677e;border-radius:12px;box-shadow:0 8px 28px #06142247;font:13px/1.4 system-ui,sans-serif;text-align:left;color-scheme:dark}
#nav-editor *{box-sizing:border-box}
#nav-editor summary{position:sticky;top:0;background:#101e30;z-index:1;cursor:pointer;padding:11px 14px;font-weight:650;letter-spacing:.02em}
#nav-editor summary span{float:right;font-weight:500;color:#83ebdb}
#nav-editor section{padding:0 12px 12px;display:grid;gap:7px}
#nav-editor .row{display:flex;gap:6px;align-items:end}
#nav-editor .row>*{flex:1;min-width:0}
#nav-editor :is(button,input,select){font:inherit;background:#20344b;border:1px solid #4b6178;color:inherit;padding:6px;border-radius:6px;min-width:0;width:100%;margin:0}
#nav-editor :is(button,select){cursor:pointer}
#nav-editor button:hover{border-color:#91efdf}
#nav-editor button[aria-pressed=true],#nav-editor .primary{background:#77e5cf;color:#0a2530;font-weight:650}
#nav-editor label{font-size:12px;color:#c1d1e1;display:grid;gap:3px}
#nav-editor fieldset{border:0;padding:0;margin:0;min-width:0;display:grid;gap:8px}
#nav-editor [hidden]{display:none!important}
#nav-editor small{font:12px/1.45 system-ui;color:#c1d1e1}
#nav-editor output{color:#92e8d7;font-size:12px}
#nav-editor .remove{color:#ffb6aa}
#nav-editor :focus-visible{outline:2px solid #ffb842}
</style>
<details open>
<summary>Navigation editor <span id="count"></span></summary>
<section>
<div class="row"><select aria-label="Edit scene" id="scene"></select><button id="mode">${walking ? 'Use Orbit' : 'Use Walking'}</button></div>
<button class="primary" id="create">${walking ? 'Capture player position · P' : 'Place marker'}</button>
<small id="help">${walking ? 'Look where you want to face. Press P to capture, then Esc to edit.' : 'Choose Place marker, then click a floor or road. Drag to orbit.'}</small>
<fieldset hidden>
<select aria-label="Selected marker" id="markers"></select>
<label>Name<input maxlength="80" id="name" autocomplete="off"></label>
<div class="row">${['x', 'y', 'z'].map((k) => '<label>' + k.toUpperCase() + '<input type="number" step="any" id="' + k + '"></label>').join('')}</div>
<div class="row">${['yaw', 'pitch', 'radius'].map((k, i) => '<label>' + ['Yaw °', 'Pitch °', 'Radius'][i] + '<input type="number" step="any" id="' + k + '"></label>').join('')}</div>
<label>Destination<select id="destination"></select></label>
<div class="row"><button id="move">${walking ? 'Recapture' : 'Move'}</button><button id="preview">${walking ? 'Go to' : 'Focus'}</button><button class="remove" id="remove">Delete</button></div>
<a id="test-walk" target="_blank" rel="noopener" style="color:#92e8d7;text-align:center;padding:4px">Test walk from here ↗</a>
</fieldset>
<div class="row"><button id="export">Export JSON</button><button id="import">Import JSON</button><button id="exit">Exit editor</button></div>
<input hidden type="file" accept=".json,application/json" id="file">
<output role="status" aria-live="polite">Saved in this browser only</output>
</section>
</details>`
    canvas.parentElement!.appendChild(panel)
    // Typing a name must never move the player or activate scene interactions.
    for (const type of ['keydown', 'click', 'pointerdown'])
        panel.addEventListener(type, (e) => e.stopPropagation())
    return panel
}
