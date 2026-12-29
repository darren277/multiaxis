import { expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import anatomy from '../data/infographics/computer-anatomy.json'

it('discovers new charts, sorts titles and rejects mismatched identifiers before publishing', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'multiaxis-catalog-'))
    const directory = join(cwd, 'data', 'infographics')
    const build = () =>
        execFileSync(
            process.execPath,
            [
                '--experimental-strip-types',
                resolve('build-infographic-catalog.mjs'),
            ],
            { cwd, stdio: 'pipe' },
        )
    const catalog = () =>
        JSON.parse(
            readFileSync(join(cwd, 'data', 'infographic-catalog.json'), 'utf8'),
        )
    try {
        mkdirSync(directory, { recursive: true })
        const charts = [
            { id: 'z-chart', title: 'A title' },
            { id: 'a-chart', title: 'Z title' },
        ]
        for (const chart of charts) {
            writeFileSync(
                join(directory, chart.id + '.json'),
                JSON.stringify({ ...anatomy, ...chart }),
            )
        }
        build()
        expect(catalog()).toEqual(charts)
        writeFileSync(join(directory, 'wrong.json'), JSON.stringify(anatomy))
        expect(build).toThrow(/Invalid definition/)
        rmSync(join(directory, 'wrong.json'))
        writeFileSync(
            join(directory, 'notes_local.json'),
            JSON.stringify(anatomy),
        )
        expect(build).toThrow(/looks private/)
        expect(catalog()).toEqual(charts)
    } finally {
        rmSync(cwd, { recursive: true, force: true })
    }
})
