// Scene spec for article figures (written by the content pipeline's visual_build step).
// One JSON file per figure: <slug>/<id>.scene.json, served next to embed.html.

export type Vec3 = [number, number, number]

export type ThemeColors = {
    surface: string
    text: string
    muted: string
    grid: string
    neutral: string // "what the store sees": every point the same
    series: string[] // categorical slots, fixed order
    good: string
    critical: string
}

export type FigureTheme = { light: ThemeColors; dark: ThemeColors }

export type FigureView = {
    id: string
    label: string
    colorBy: null | 'group' | 'outcome'
    note?: string // one line under the toggle row
}

export type ScatterPoint = {
    id: string
    x: number
    y: number
    z: number
    group: string
    outcome?: 'worked' | 'failed'
    label: string
}

export type ScatterQuery = {
    id: string
    label: string
    x: number
    y: number
    z: number
    k: number
}

export type ScatterSpec = {
    kind: 'scatter3d'
    groups: { id: string; label: string }[]
    points: ScatterPoint[]
    queries: ScatterQuery[]
    views: FigureView[]
    pointRadius?: number
}

export type LayeredSpec = {
    kind: 'layered3d'
    svg: string // file name, relative to the scene.json
    width?: number // world units across
    layerSpacing?: number // world units between layers
}

export type FigureSpec = (ScatterSpec | LayeredSpec) & {
    version: 1
    title: string
    alt: string
    camera: { position: Vec3; target: Vec3; fov?: number }
    theme: FigureTheme
    footnote?: string
}

const FIG_PATTERN = /^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)+$/

/** Read ?fig=<slug>/<id> and resolve the scene URL next to the page. */
export function figureUrlFromLocation(search: string): string | null {
    const fig = new URLSearchParams(search).get('fig')
    if (!fig || !FIG_PATTERN.test(fig)) return null
    return `./${fig}.scene.json`
}

export function themeFromLocation(search: string): 'light' | 'dark' {
    const t = new URLSearchParams(search).get('theme')
    if (t === 'dark' || t === 'light') return t
    if (t === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
        return 'dark'
    return 'light'
}

/** k nearest points to q by straight-line distance (stand-in for cosine distance). */
export function nearest(points: ScatterPoint[], q: ScatterQuery): ScatterPoint[] {
    return points
        .map((p) => ({ p, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 }))
        .sort((a, b) => a.d - b.d)
        .slice(0, q.k)
        .map((e) => e.p)
}
