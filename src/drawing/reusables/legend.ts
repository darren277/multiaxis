export type LegendEntry = { label: string; color: string }

/** A small colour key. Does nothing without entries. */
export function mountLegend(entries?: LegendEntry[]) {
    document.getElementById('scene-legend')?.remove()
    if (!entries?.length) return
    const box = document.createElement('div')
    box.id = 'scene-legend'
    box.style.cssText =
        'position:fixed;left:12px;bottom:12px;z-index:10000;padding:8px 12px;border-radius:6px;background:rgba(16,24,38,.85);color:#fff;font:13px/1.6 system-ui;pointer-events:none'
    for (const { label, color } of entries) {
        const row = document.createElement('div')
        const swatch = document.createElement('span')
        swatch.style.cssText =
            'display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px'
        swatch.style.backgroundColor = color
        row.append(swatch, label)
        box.append(row)
    }
    document.body.append(box)
}
