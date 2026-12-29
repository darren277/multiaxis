#!/usr/bin/env node
// Makes the sample data of the DataCity scene from the public npm registry:
// a block per library, and a building per major version that grows with every
// release.
//
//   node tools/npm-releases-city.mjs data/npm_city.json 2024
import { writeFileSync } from 'node:fs'

const GROUPS = {
    '3D graphics': [
        'three',
        'babylonjs',
        'regl',
        'cannon-es',
        '3d-force-graph',
    ],
    Charts: ['d3', 'chart.js', 'highcharts', 'plotly.js', 'vega', 'echarts'],
    Interfaces: ['react', 'vue', 'svelte', 'preact', 'lit', 'angular'],
    'Build tools': ['webpack', 'rollup', 'vite', 'esbuild', 'gulp', 'grunt'],
    Testing: ['jest', 'mocha', 'vitest', 'cypress', 'ava'],
    Servers: ['express', 'fastify', 'koa', '@hapi/hapi', 'next', 'socket.io'],
    'Everyday tools': [
        'lodash',
        'moment',
        'axios',
        'typescript',
        'eslint',
        'prettier',
    ],
}
const EXAMPLES = 12
const [output, last = '2024'] = process.argv.slice(2)
if (!output) {
    console.error('Usage: node tools/npm-releases-city.mjs OUT.json [YEAR]')
    process.exit(1)
}
const [start, end] = [2011, Number(last)]

// Libraries that stay below 1.0 for years get a building per ten versions.
function building(version) {
    const [major, minor] = version.split('.').map(Number)
    if (major || minor < 20) return `v${major}`
    const ten = Math.floor(minor / 10) * 10
    return `v0.${ten} to 0.${ten + 9}`
}

const districts = []
const blocks = []
const buildings = []
for (const [group, names] of Object.entries(GROUPS)) {
    districts.push({ id: group, label: group })
    for (const name of names) {
        const response = await fetch(
            'https://registry.npmjs.org/' + name.replace('/', '%2f'),
        )
        if (!response.ok) throw new Error(name + ': HTTP ' + response.status)
        const { time } = await response.json()
        blocks.push({ id: name, label: name, district: group })
        const found = new Map()
        for (const [version, at] of Object.entries(time)) {
            // Only finished releases: nightly builds would drown the rest.
            const year = Number(at.slice(0, 4))
            if (!/^\d+\.\d+\.\d+$/.test(version) || year > end) continue
            const label = building(version)
            if (!found.has(label)) found.set(label, [])
            found.get(label).push({ label: version, at, year })
        }
        for (const [label, releases] of found) {
            releases.sort((a, b) => a.at.localeCompare(b.at))
            const amounts = Array(end - start + 1).fill(0)
            for (const { year } of releases)
                amounts[Math.max(0, year - start)]++
            const n = Math.min(EXAMPLES, releases.length)
            const examples = Array.from({ length: n }, (_, i) => {
                const at = n > 1 ? (i * (releases.length - 1)) / (n - 1) : 0
                const { label: version, year } = releases[Math.round(at)]
                return { label: version, year }
            })
            buildings.push({
                id: `${name}/${label}`,
                label,
                block: name,
                amounts,
                examples,
            })
        }
    }
}
const city = {
    version: 1,
    title: 'npm releases',
    unit: 'releases',
    start,
    end,
    districts,
    blocks,
    buildings,
}
writeFileSync(output, JSON.stringify(city) + '\n')
console.log(
    `${buildings.length} buildings on ${blocks.length} blocks -> ${output}`,
)
