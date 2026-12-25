// Frame, shelf edging, recessed backing and plinth. These tints multiply
// the existing hardwood grain, which is warmer than the swatches.
export const woods = {
    Walnut: [0xbe8255, 0xe4ae72, 0x86543a, 0x633b27],
    Oak: [0xffd897, 0xffeabd, 0xd4ae79, 0x986436],
    Mahogany: [0xa54a3c, 0xe48a63, 0x78312a, 0x572022],
    Ash: [0xefffff, 0xffffff, 0xc1dfed, 0x98a7b2],
    Teak: [0xec9347, 0xffc471, 0xbc662e, 0x713714],
    Ebony: [0x383742, 0x756f76, 0x242637, 0x191b26],
} as const

export const sheen = { Matte: 0.94, Satin: 0.72, Polished: 0.26 }
export const trims = {
    Wood: { color: 0xffffff, metalness: 0, roughness: 0.72 },
    Brass: { color: 0xffc764, metalness: 0.48, roughness: 0.29 },
    Iron: { color: 0x424650, metalness: 0.35, roughness: 0.56 },
}
export const profiles = ['Plain', 'Classic', 'Ornate'] as const

export type CaseStyle = {
    wood: keyof typeof woods
    sheen: keyof typeof sheen
    trim: keyof typeof trims
    profile: (typeof profiles)[number]
    panels: boolean
}

export const defaultStyle: CaseStyle = {
    wood: 'Walnut',
    sheen: 'Satin',
    trim: 'Wood',
    profile: 'Classic',
    panels: false,
}
const key = 'multiaxis.library.bookcaseStyle'

function savedStyle(): CaseStyle {
    try {
        const value = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (
            value &&
            Object.prototype.hasOwnProperty.call(woods, value.wood) &&
            Object.prototype.hasOwnProperty.call(sheen, value.sheen) &&
            Object.prototype.hasOwnProperty.call(trims, value.trim) &&
            profiles.includes(value.profile) &&
            typeof value.panels === 'boolean'
        )
            return value
    } catch {
        /* Private browsing or an obsolete preference. */
    }
    return defaultStyle
}

export function appearancePanel(apply: (style: CaseStyle) => void) {
    let style = savedStyle()
    const details = document.createElement('details')
    details.style.cssText = 'position:relative;margin-bottom:6px'
    const summary = document.createElement('summary')
    summary.textContent = 'Bookcase appearance'
    summary.style.cssText =
        'cursor:pointer;font-weight:600;padding:4px 0;color:#a4eddb'
    const panel = document.createElement('div')
    panel.style.cssText =
        'position:absolute;top:100%;right:-8px;z-index:5;background:#172134;color:white;width: min(268px,75vw);max-height:65vh;overflow:auto;padding:10px;border:1px solid #496078;border-radius:7px;box-shadow:0 8px 22px #0006'
    details.append(summary, panel)
    const refresh: Array<() => void> = []
    function set(next: CaseStyle) {
        style = next
        apply(style)
        refresh.forEach((fn) => fn())
        try {
            localStorage.setItem(key, JSON.stringify(style))
        } catch {
            /* session only */
        }
    }

    function choices(
        field: Exclude<keyof CaseStyle, 'panels'>,
        title: string,
        values: readonly string[],
    ) {
        const row = document.createElement('div')
        row.setAttribute('role', 'group')
        row.setAttribute('aria-label', title)
        row.style.cssText =
            'display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:5px 0 10px'
        panel.append(title, row)
        for (const value of values) {
            const button = document.createElement('button')
            button.type = 'button'
            button.textContent = value
            button.style.cssText =
                'cursor:pointer;border-radius:4px;padding:6px 2px;border:1px solid #52708b;font:12px system-ui'
            if (field === 'wood') {
                const chip = document.createElement('span')
                chip.style.cssText =
                    'display:block;height:12px;border-radius:2px;margin:0 4px 4px;background:#' +
                    woods[value as keyof typeof woods][0]
                        .toString(16)
                        .padStart(6, '0')
                button.prepend(chip)
            }
            button.onclick = () => set({ ...style, [field]: value })
            refresh.push(() => {
                const active = style[field] === value
                button.setAttribute('aria-pressed', String(active))
                button.style.background = active ? '#8ee5d1' : '#26384c'
                button.style.color = active ? '#102238' : 'white'
            })
            row.append(button)
        }
    }
    choices('wood', 'Wood finish', Object.keys(woods))
    choices('sheen', 'Surface sheen', Object.keys(sheen))
    choices('profile', 'Moulding', profiles)
    choices('trim', 'Trim material', Object.keys(trims))
    const label = document.createElement('label')
    const panels = document.createElement('input')
    panels.type = 'checkbox'
    panels.onchange = () => set({ ...style, panels: panels.checked })
    refresh.push(() => {
        panels.checked = style.panels
    })
    label.append(panels, ' Raised back panels')
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.textContent = 'Reset style'
    reset.style.cssText = 'float:right;cursor:pointer'
    reset.onclick = () => set(defaultStyle)
    panel.append(label, reset)
    details.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            details.open = false
            summary.focus()
        }
    })
    // Keep clicks on the label or scroll area inside the open panel.
    const outside = (event: PointerEvent) => {
        if (!details.contains(event.target as Node)) details.open = false
    }
    details.addEventListener('toggle', () => {
        if (details.open)
            document.addEventListener('pointerdown', outside, true)
        else document.removeEventListener('pointerdown', outside, true)
    })
    details.addEventListener('focusout', (event) => {
        if (
            event.relatedTarget &&
            !details.contains(event.relatedTarget as Node)
        )
            details.open = false
    })
    refresh.forEach((fn) => fn())
    apply(style)
    return details
}
