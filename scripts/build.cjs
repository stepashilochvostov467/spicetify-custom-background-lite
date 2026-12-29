const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { minify } = require('terser');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('src/extension.js');
for (const marker of ['__BASE_STYLES__', '__EFFECTS__']) {
    if (source.split(marker).length !== 2) throw Error('Expected one build marker: ' + marker);
}
const surfaces = read('src/base-surfaces.css') + read('src/surface-fix.css');
const dictionary = path.join(root, 'node_modules/kuromoji/dict');
const hashes = Object.fromEntries(fs.readdirSync(dictionary).map(name => [
    name, 'sha256-' + require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dictionary, name))).digest('base64')
]));
const worker = require('esbuild').buildSync({
    entryPoints: [path.join(root, 'src/roman-worker.js')], bundle: true, write: false,
    minify: true, platform: 'browser', define: { DICT_HASHES: JSON.stringify(hashes) }
}).outputFiles[0].text;
const features = 'const romanWorkerSource = ' + JSON.stringify(worker) + ';\n' +  ['features', 'effects', 'studio', 'panel-lyrics', 'panel-reading', 'panel-stage', 'panel-timing', 'panel-wallpaper', 'panel-canvas', 'panel-translation', 'local-translator-worker', 'panel-local', 'import-preview'].map(name => read('src/' + name + '.js')).join('\n');
const notices = ['hangul-romanization/LICENSE', 'wanakana/LICENSE', 'doublearray/LICENSE.txt', 'kuromoji/LICENSE-2.0.txt']
    .map(file => file + '\n' + read('node_modules/' + file).trim()).join('\n\n');
const output = source.replace('__BASE_STYLES__', () => surfaces).replace('__EFFECTS__', () => features);
async function build() {
    const { code } = await minify(output, {
        compress: { passes: 2 },
        format: { comments: /^!|@license|@preserve/i }
    });
    if (!code) throw Error('Empty extension build');
    new vm.Script(code, {filename:'custom-bg.js'});
    fs.writeFileSync(path.join(root, 'custom-bg.js'), code + '\n/*! Kuromoji © Takuya Asano and Atilika Inc. and contributors. Third-party licenses:\n' + notices + '\n*/\n');
    console.log('Built custom-bg.js (' + Buffer.byteLength(code) + ' bytes)');
}

build().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
