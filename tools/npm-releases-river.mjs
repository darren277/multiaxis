#!/usr/bin/env node
// Makes the sample data of the River scene: how often some well-known libraries
// were released, month by month, from the public npm registry.
//
//   node tools/npm-releases-river.mjs data/npm_river.json 2024-12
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
}
const [output, end = '2024-12'] = process.argv.slice(2)
if (!output) {
    console.error('Usage: node tools/npm-releases-river.mjs OUT.json [YYYY-MM]')
    process.exit(1)
}
const start = '2011-01'
const number = (month) => {
    const [y, m] = month.split('-').map(Number)
    return y * 12 + m - 1
}
const months = number(end) - number(start) + 1
const topics = []
for (const [group, names] of Object.entries(GROUPS)) {
    topics.push({ id: group, label: group, parent: null })
    for (const name of names) {
        const response = await fetch('https://registry.npmjs.org/' + name)
        if (!response.ok) throw new Error(name + ': HTTP ' + response.status)
        const { time } = await response.json()
        const days = Array(months).fill(0)
        const amount = Array(months).fill(0)
        const seen = new Set()
        for (const [version, at] of Object.entries(time)) {
            // Only finished releases: nightly builds would drown the rest.
            if (!/^\d+\.\d+\.\d+$/.test(version)) continue
            const i = number(at.slice(0, 7)) - number(start)
            if (i < 0 || i >= months) continue
            amount[i]++
            if (!seen.has(at.slice(0, 10))) days[i]++
            seen.add(at.slice(0, 10))
        }
        topics.push({
            id: name,
            label: name,
            parent: group,
            series: { days, amount },
        })
    }
}
const map = {
    version: 1,
    title: 'Releases on npm',
    start,
    measures: [
        { id: 'days', label: 'Days with a release' },
        { id: 'amount', label: 'Releases' },
    ],
    topics,
}
writeFileSync(output, JSON.stringify(map) + '\n')
console.log(`${topics.length} topics, ${months} months -> ${output}`)
