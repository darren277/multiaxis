import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { compileDefinition } from './src/drawing/infographics/definition.ts'

// Publish a small index after syncing the charts. Never require public S3 listing.
const directory = 'data/infographics'
const catalog = readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .map((name) => {
        const input = JSON.parse(readFileSync(directory + '/' + name, 'utf8'))
        const { definition } = compileDefinition(input, name.slice(0, -5))
        return { id: definition.id, title: definition.title }
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'en'))

writeFileSync(
    'data/infographic-catalog.json',
    JSON.stringify(catalog, null, 2) + '\n',
)
