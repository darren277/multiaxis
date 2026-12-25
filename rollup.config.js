import typescript from '@rollup/plugin-typescript';
import terser  from '@rollup/plugin-terser';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import replace from '@rollup/plugin-replace';

export default {
    input: {
        main: 'src/main.ts',
        //config: 'src/config/index.ts',
    },
    output: {
        dir: 'dist/',
        format: 'es',
        sourcemap: true,

        // Nice‑looking filenames
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',

        manualChunks(id) {
            if (id.replaceAll('\\', '/').includes('node_modules/cube-solver/')) return 'cube-solver';
            if (id.replaceAll('\\', '/').includes('node_modules/chess.js/')) return 'chess.js';
            if (id.includes('node_modules')) return 'vendor';   // shared libs
            if (id.includes('/src/config/')) return 'config';   // eager config
            // every other file keeps default: 1 chunk per dynamic import
        }
    },
    plugins: [
        {
            name: 'bundled-json',
            transform(source, id) {
                const file = id.replaceAll('\\', '/')
                if (
                    file.endsWith('helvetiker_regular.typeface.json') ||
                    file.endsWith('/data/infographics.json') ||
                    file.endsWith('/navigation/navigation.json')
                ) {
                    return { code: 'export default ' + JSON.stringify(JSON.parse(source)), map: null }
                }
            }
        },
        replace({
            preventAssignment: true,
            values: {
                __LOG_LEVEL__: JSON.stringify(process.env.LOG_LEVEL || 'info')
            }
        }),
        nodeResolve({
            exclude: [
                'src/imagery/**/*',
                'src/textures/**/*',
                //'src/drawings_local.ts'
            ]
        }),
        //terser()
        commonjs(),
        typescript({
            tsconfig: './tsconfig.json', rootDir: '.',
            sourceMap: true,
            inlineSources: true,
            declaration: false, // no need for .d.ts files
            noEmitOnError: true, // fail on type errors
        }),
    ],
    exclude: [
        'src/imagery/**',
        'src/textures/**'
    ],
};
