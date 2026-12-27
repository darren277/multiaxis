#!/usr/bin/env node
// Makes a coverage map out of a tree of categories, such as data/philpapers.json.
//
//   node tools/tree-to-coverage.mjs data/philpapers.json data/philpapers_coverage.json "PhilPapers categories"
//
// Links run from a category to the one above it. The first two levels below the
// root become the land. The height is the number of categories under each area,
// and a category that is listed directly under two or more areas has no clear topic.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function treeToCoverage({ nodes, links }, title) {
    const name = new Map(nodes.map((n) => [n.id, n.name]))
    const above = new Map(nodes.map((n) => [n.id, new Set()]))
    const below = new Map(nodes.map((n) => [n.id, new Set()]))
    for (const { source, target } of links) {
        above.get(source).add(target)
        below.get(target).add(source)
    }
    const roots = nodes.filter((n) => !above.get(n.id).size)
    if (roots.length !== 1) throw new Error('Expected a single root.')
    const under = (id) => {
        const found = new Set()
        const todo = [id]
        while (todo.length)
            for (const child of below.get(todo.pop()))
                if (!found.has(child)) {
                    found.add(child)
                    todo.push(child)
                }
        return found.size
    }
    const topics = []
    const areas = new Set()
    for (const branch of below.get(roots[0].id)) {
        topics.push({ id: 'b' + branch, label: name.get(branch), parent: null })
        for (const area of below.get(branch)) {
            if (areas.has(area)) continue
            areas.add(area)
            topics.push({
                id: 't' + area,
                label: name.get(area),
                parent: 'b' + branch,
                amount: under(area),
                parts: [...below.get(area)]
                    .map((id) => ({ label: name.get(id), amount: under(id) }))
                    .sort((a, b) => b.amount - a.amount),
            })
        }
    }
    const unplaced = nodes
        .map((n) => ({
            id: 'c' + n.id,
            label: n.name,
            maybe: [...above.get(n.id)]
                .filter((id) => areas.has(id))
                .map((id) => 't' + id),
        }))
        .filter((n) => n.maybe.length >= 2 && !areas.has(+n.id.slice(1)))
    return { version: 1, title, unit: 'categories', topics, unplaced }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const [input, output, title] = process.argv.slice(2)
    if (!output) {
        console.error(
            'Usage: node tools/tree-to-coverage.mjs TREE.json OUT.json [TITLE]',
        )
        process.exitCode = 1
    } else {
        const map = treeToCoverage(
            JSON.parse(readFileSync(input, 'utf8')),
            title,
        )
        writeFileSync(output, JSON.stringify(map) + '\n')
        console.log(
            `${map.topics.length} topics, ${map.unplaced.length} without a clear one -> ${output}`,
        )
    }
}
