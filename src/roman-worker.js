import { convert } from 'hangul-romanization';
import { toRomaji } from 'wanakana';
import Tokenizer from 'kuromoji/src/Tokenizer.js';
import Dictionaries from 'kuromoji/src/dict/DynamicDictionaries.js';

let tokenizer;
async function dictionary(name, Type = Uint8Array) {
    const file = name + '.dat.gz';
    const url = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/' + file;
    const response = await fetch(url, {
        credentials: 'omit', cache: 'force-cache', signal: AbortSignal.timeout(60000),
        integrity: DICT_HASHES[file]
    });
    if (!response.ok) throw Error('Dictionary unavailable');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Type(await new Response(stream).arrayBuffer());
}

async function japanese() {
    const dict = new Dictionaries();
    const [base, check, costs, tid, pos, map, ...unknown] = await Promise.all([
        dictionary('base', Int32Array), dictionary('check', Int32Array), dictionary('cc', Int16Array),
        dictionary('tid'), dictionary('tid_pos'), dictionary('tid_map'), dictionary('unk'),
        dictionary('unk_pos'), dictionary('unk_map'), dictionary('unk_char'),
        dictionary('unk_compat', Uint32Array), dictionary('unk_invoke')
    ]);
    dict.loadTrie(base, check);
    dict.loadConnectionCosts(costs);
    dict.loadTokenInfoDictionaries(tid, pos, map);
    dict.loadUnknownDictionaries(...unknown);
    return new Tokenizer(dict);
}

const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const kanji = /\p{Script=Han}/u;
function reading(text, parser, ja) {
    const line = text.replace(/[가-힣]+/g, word => convert(word));
    if (!ja || !(kana.test(line) || kanji.test(line))) return line;
    if (!parser) return toRomaji(line);
    return parser.tokenize(line).map(token => {
        const word = token.surface_form;
        const sound = token.pos === '助詞' && word === 'は' ? 'わ'
            : token.pos === '助詞' && word === 'へ' ? 'え' : token.pronunciation || token.reading || word;
        return toRomaji(sound);
    }).join(' ').replace(/\s+/g, ' ').replace(/ +([、。！？,.!?])/g, '$1').trim();
}

self.onmessage = async ({ data: { id, lines, language } }) => {
    const ja = /^ja(?:-|$)|^jpn$/.test(language) || lines.some(line => kana.test(line));
    let parser, partial = false;
    if (ja && lines.some(line => kanji.test(line))) {
        try { parser = await (tokenizer ||= japanese()); }
        catch { tokenizer = null; partial = true; }
    }
    const results = lines.map(text => {
        if (!/[가-힣]|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}/u.test(text)) return '';
        const value = reading(text, parser, ja);
        return value === text ? '' : value;
    });
    self.postMessage({ id, results, partial });
};
