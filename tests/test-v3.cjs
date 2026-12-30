const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = fs.readFileSync('custom-bg.js','utf8');
fs.mkdirSync('test-results', {recursive:true});
(async () => {
    const browser = await chromium.launch({ headless: true, args:['--disable-gpu'], channel: 'chrome' });
    const page = await browser.newPage({ viewport:{width:1440,height:1000} });
    const errors=[];page.on('pageerror', e=>errors.push(e.message));
    // A local test origin with no external network calls.
    await page.route('https://cbp.test/**',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html><head><style>body{margin:0;background:#121212;color:white}#main{display:grid;grid-template-columns:260px 1fr;gap:8px;height:100vh}.yQCyOSVcMCen_NJKPHB6{padding:24px}.R1kU6b2KxZc8FWfbYf3m{padding:40px}.XvuTwlgQRqJ5NnVLN9ZH{position:fixed;bottom:0;height:90px;width:100%}h1{font-size:64px}.main-trackList-rowTitle{margin-top:40px;font-size:24px}</style></head><body><div id="main"><nav class="yQCyOSVcMCen_NJKPHB6"><h3>Моя медиатека</h3><p>Любимые треки</p></nav><main class="R1kU6b2KxZc8FWfbYf3m"><h1>Любимые треки</h1><p class="main-trackList-rowTitle">Музыка для тебя</p></main><footer class="XvuTwlgQRqJ5NnVLN9ZH"><div data-testid="now-playing-bar">Название трека</div></footer></div></body></html>`}));
    await page.route('https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/*', route => route.fulfill({
        headers: {'Access-Control-Allow-Origin':'*'}, contentType:'application/octet-stream',
        body:fs.readFileSync('node_modules/kuromoji/dict/' + new URL(route.request().url()).pathname.split('/').pop())
    }));
    await page.goto('https://cbp.test/');
    await page.evaluate(async()=>{
        const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g"><stop stop-color="#f5ead0"/><stop offset="1" stop-color="#829ee0"/></linearGradient></defs><path fill="url(#g)" d="M0 0h1200v800H0z"/></svg>';
        window.testImage='data:image/svg+xml;base64,'+btoa(svg);
        const db=await new Promise((r,j)=>{const q=indexedDB.open('CBP_Storage',1);q.onupgradeneeded=()=>q.result.createObjectStore('images');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});
        await new Promise(r=>{const t=db.transaction('images','readwrite');t.objectStore('images').put(window.testImage,'cbp_bg_image');t.oncomplete=r;});db.close();
        localStorage.setItem('cbp_bg_opacity','0.32');localStorage.setItem('cbp_ai_color','true');
        window.notifications=[]; window.playerHandlers={};window.calls=[];window.playerEvents={};
        const area=document.querySelector('.R1kU6b2KxZc8FWfbYf3m');
        area.insertAdjacentHTML('afterbegin','<div class="main-entityHeader-container"><div class="uP1rcUSIWCFaOZaoH0ZG" style="background-color:rgb(80,56,160)"></div></div><div class="P1kwly6O5plr1VQVdOLV" style="background:rgba(53,53,53,.7)"></div><div class="r8bczAWCEgb9_L0iyIcc" style="background-image:linear-gradient(#353535b3,transparent)"></div><header class="main-topBar-container"><div class="main-topBar-background"></div></header><div class="rrn0EjHTu7eCxn9G0Rrc iPo4a2lbrsxW9Iedav3h" style="background:#2d2b3c"></div>');
        window.Spicetify={Platform:{PlayerAPI:{_events:{addListener:(key,handler)=>playerHandlers[key]=handler}}},LocalStorage:{get:k=>localStorage.getItem(k),set:(k,v)=>localStorage.setItem(k,v)},showNotification:(m,e)=>notifications.push([m,e]),Topbar:{Button:class {constructor(label,icon,fn){this.element=document.createElement('button');this.element.title=label;this.element.onclick=fn;document.body.append(this.element);}}},Player:{data:{item:{metadata:{title:'Тестовый трек',artist_name:'Исполнитель',image_url:window.testImage}}},addEventListener:(type,fn)=>playerEvents[type]=fn,isPlaying:()=>false,getProgress:()=>60000,getDuration:()=>180000,back:()=>calls.push('back'),next:()=>calls.push('next'),togglePlay:()=>calls.push('play'),seek:v=>calls.push(['seek',v])}};
    });
    await page.addScriptTag({content:source});
    await page.waitForFunction(()=>window.CBP?.app.menu);
    assert.equal(await page.evaluate(()=>!!CBP.app.translationCachePromise),false,'No translation cache read on startup');
    await page.keyboard.press('Alt+b');
    await page.locator('#cbp-studio').waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+p');
    assert.equal(await page.evaluate(()=>CBP.app.transferDialog.hidden),false);
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>{
        const keyCodes=['KeyM'];
        return {
            handled:keyCodes.map(code=>!document.body.dispatchEvent(new KeyboardEvent('keydown',{
                code,key:code.at(-1).toLowerCase(),altKey:true,bubbles:true,cancelable:true
            }))),
            panelHidden:document.querySelector('#cbp-lyrics').hidden,
            playerSubscriptions:Object.keys(playerEvents)
        };
    }),{handled:[false],panelHidden:true,playerSubscriptions:['songchange','onplaypause']});
    await page.evaluate(() => {
        const player = Spicetify.Player;
        player.data.item.uri = 'spotify:track:Example123';
        player.getProgress = () => 1800;
        const nativeAudio = document.createElement('button');
        nativeAudio.setAttribute('aria-label', 'Switch to audio');
        nativeAudio.onclick = () => calls.push('audio mode');
        document.querySelector('[data-testid="now-playing-bar"]').append(nativeAudio);
        Spicetify.CosmosAsync = { get: async () => ({ lyrics: {
            language: 'en', syncType: 'LINE_SYNCED',
            lines: [{ words: 'Hello', startTimeMs: '1000' }, { words: 'Goodbye', startTimeMs: '2000' }]
        } }) };
        CBP.app.requestLocalRussianTranslation = async text => ({ Hello: 'Привет', Goodbye: 'Пока' }[text]);
    });
    await page.keyboard.press('Alt+v');
    await page.locator('#cbp-lyrics').waitFor();
    await page.locator('#cbp-lyrics [aria-current="true"]').filter({ hasText: 'Hello' }).waitFor();
    assert.deepEqual(await page.locator('#cbp-lyrics').evaluate(panel => {
        const {top, bottom} = panel.getBoundingClientRect();
        return [top, bottom, innerHeight];
    }), [0, 1000, 1000]);
    const lineLifted = () => {
        const transform = getComputedStyle(document.querySelector('#cbp-lyrics .cbp-line[aria-current]')).transform;
        return new DOMMatrixReadOnly(transform === 'none' ? undefined : transform).m42 < 0;
    };
    await page.waitForFunction(lineLifted);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#cbp-lyrics .cbp-line[aria-current]')).transform === 'none');
    await page.emulateMedia({reducedMotion: 'no-preference'});
    await page.locator('#cbp-lyrics [data-translation]').click();
    await page.locator('#cbp-lyrics .cbp-translation').filter({ hasText: 'Привет' }).waitFor();
    assert.deepEqual(await page.evaluate(() => ({
        calls, artwork: document.querySelector('.cbp-lyric-art').dataset.source,
        cover: !!document.querySelector('.cbp-lyric-art img'),
    })), { calls: [], artwork: 'cover', cover: true });
    assert.ok(await page.evaluate(() => document.querySelector('#main').getBoundingClientRect().right <= document.querySelector('#cbp-lyrics').getBoundingClientRect().left));
    await page.evaluate(() => {
        window.nextLoads = 0;
        window.nextTranslations = 0;
        Spicetify.Queue = { nextTracks: [{contextTrack:{uri:'spotify:track:Next123'}}] };
        Spicetify.CosmosAsync.get = async () => {
            nextLoads++;
            return {lyrics:{language:'en',lines:[{words:'Tomorrow'}]}};
        };
        CBP.app.requestLocalRussianTranslation = async () => {nextTranslations++; return 'Завтра';};
    });
    assert.equal(await page.evaluate(()=>document.body.classList.contains('cbp-replace')),false);
    await page.evaluate(()=>{
        document.querySelector('[aria-label="Switch to audio"]').remove();
        Spicetify.Player.origin = {canSendSignal:()=>true,sendSignal:name=>calls.push(name)};
    });
    await page.waitForFunction(() => nextTranslations === 1);
    await page.evaluate(() => {Spicetify.Player.data.item.uri='spotify:track:Next123';});
    await page.locator('#cbp-lyrics .cbp-translation').filter({hasText:'Завтра'}).waitFor();
    assert.deepEqual(await page.evaluate(()=>[nextLoads,nextTranslations,calls.length]),[1,1,0]);
    await page.waitForFunction(()=>document.body.classList.contains('cbp-replace'));
    await page.evaluate(()=>{
        const button=document.createElement('button');
        button.textContent='Переключиться на аудиорежим';
        button.onclick=()=>calls.push('forced audio');
        document.querySelector('[data-testid="now-playing-bar"]').append(button);
    });
    await page.waitForFunction(()=>!document.body.classList.contains('cbp-replace'),null,{timeout:3500});
    await page.evaluate(()=>CBP.app.refreshLyrics(true));
    assert.deepEqual(await page.evaluate(()=>calls),[]);
    await page.evaluate(()=>{
        document.querySelector('[data-testid="now-playing-bar"] button').remove();
        delete Spicetify.Player.origin;
    });
    assert.deepEqual(await page.evaluate(()=>{
        const app = CBP.app;
        const before = Spicetify.Platform;
        const writes = [];
        Spicetify.Platform = {VideoAPI: {getQuality: () => ({selected:'auto'}), setQuality: value => writes.push(value)}};
        app.stageHeartbeat();
        app.renderStage();
        Spicetify.Platform = before;
        return [writes, 'clipRecovery' in CBP.normalize({clipRecovery: true}), !!document.querySelector('#cbp-clip-audio')];
    }), [[], false, false]);
    console.log('Manual video mode preserved on panel open, track change and lyric refresh');
    await page.keyboard.press('Alt+v');
    await page.locator('#cbp-lyrics').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(()=>document.querySelector('#main').offsetWidth),await page.evaluate(()=>innerWidth));
    await page.evaluate(()=>CBP.app.setBackgroundActive(true));
    await page.waitForFunction(()=>window.CBP?.app.theme?.textContent.length>100);

    const result=await page.evaluate(async()=>{
        const a=CBP.app, checks=[];
        const ok=(v,m)=>{if(!v)throw Error(m);checks.push(m);};
        ok(!a.overlay&&!a.setImmersion&&!document.querySelector('#cbp-immersion-host'),'immersion removed');
        ok(!a.menu.textContent.includes('Погружение'),'immersion controls removed');
        ok(a.settings.dim===.32,'settings migrated');
        ok(!('visualizer' in CBP.normalize({visualizer:'wave'}))&&!a.connectAudio&&!document.querySelector('#cbp-visualizer'),'visualizer and audio capture removed');
        a.showMenu(true);await a.render();
        ok(a.bg.querySelector('img'),'image background rendered');
        const player = document.querySelector('.XvuTwlgQRqJ5NnVLN9ZH');
        const playerContent = player.querySelector('[data-testid="now-playing-bar"]');
        playerContent.style.background = '#121212';
        ok(getComputedStyle(player).backgroundColor === 'rgba(10, 12, 18, 0.6)'
            && getComputedStyle(playerContent).backgroundColor === 'rgba(0, 0, 0, 0)',
        'wallpaper is visible through the player');
        const cinema = document.createElement('div');
        cinema.className = 'Root__cinema-view';
        cinema.innerHTML = '<div data-testid="video-player-cinema"></div>';
        document.querySelector('#main').append(cinema);
        ok(getComputedStyle(player).backgroundColor === 'rgb(0, 0, 0)' &&
            getComputedStyle(playerContent).backgroundColor === 'rgb(0, 0, 0)' &&
            getComputedStyle(player).visibility === 'visible','clip cinema controls have a solid background');
        cinema.classList.add('Root__cinema-view--controls-hidden');
        ok(getComputedStyle(player).visibility === 'hidden','clip cinema keeps hidden controls out of view');
        cinema.remove();
        ok(getComputedStyle(player).visibility === 'visible' &&
            getComputedStyle(player).backgroundColor === 'rgba(10, 12, 18, 0.6)' &&
            !document.querySelector('#cbp-stage-key'),'ordinary player returns without the lyrics button');
        const bundle=await a.appearanceBundle();
        ok(!('transitions' in bundle.settings),'removed transition setting is not exported');
        await a.importAppearance(bundle);ok(a.settings.dim===bundle.settings.dim,'preset imported');
        const prev=a.media;await a.queueImage(testImage+' ',++a.imageToken);
        ok(a.media!==prev&&a.bg.children.length===1&&!prev.isConnected,'background changes immediately with no crossfade layer');
        await a.queueImage('',++a.imageToken);ok(!a.media&&!a.theme.textContent,'background removal resets theme');

        const cv=document.createElement('canvas');cv.width=cv.height=32;cv.getContext('2d').fillRect(0,0,32,32);const stream=cv.captureStream(10);const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});const chunks=[];
        const recorded=new Promise(resolve=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'}));});rec.start();for(let i=0;i<6;i++){cv.getContext("2d").fillStyle=i%2?"red":"blue";cv.getContext("2d").fillRect(0,0,32,32);await new Promise(r=>setTimeout(r,100));}rec.stop();const blob=await recorded;stream.getTracks().forEach(t=>t.stop());
        const video=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
        window.lyricsCanvasFixture = video;
        await a.queueImage(video,++a.imageToken);ok(a.media.tagName==='VIDEO'&&a.media.muted&&a.media.loop,'video is muted and looped');
        await a.importAppearance({format:'custom-background-preset',version:1,name:'Video',settings:{motion:true,colorMode:'auto'},image:video});ok(a.image===video,'video preset import validated');
        for(let i=0;i<80&&!a.sample;i++)await new Promise(resolve=>setTimeout(resolve,25));
        ok(a.sample?.text===a.effectColor&&a.effectColor!=='#f7f8fc','automatic color samples the video wallpaper once it decodes');
        const wallpaper = a.media;
        ok(wallpaper.paused && wallpaper.readyState >= 2, 'paused wallpaper holds a decoded frame');
        const setPlaying = playing => {
            Spicetify.Player.isPlaying = () => playing;
            playerEvents.onplaypause();
        };
        setPlaying(true);
        setPlaying(false);
        setPlaying(true);
        await new Promise(resolve => setTimeout(resolve, 150));
        ok(!wallpaper.paused && wallpaper.currentTime > 0, 'rapid resume continues local wallpaper');
        setPlaying(false);
        const position = wallpaper.currentTime;
        await new Promise(resolve => setTimeout(resolve, 120));
        ok(wallpaper.paused && wallpaper.currentTime === position, 'pause keeps wallpaper frame in place');
        const option = a.menu.querySelector('[data-setting="pauseWallpaper"]');
        option.click();
        await new Promise(resolve => setTimeout(resolve, 100));
        ok(!wallpaper.paused && a.settings.pauseWallpaper === false, 'wallpaper can keep playing independently');
        option.click();
        await new Promise(resolve => setTimeout(resolve, 100));
        ok(wallpaper.paused && wallpaper === a.media, 'pause setting reuses the loaded video');


        return checks;
    });
    const canvasFixture = await page.evaluate(() => lyricsCanvasFixture.split(',')[1]);
    await page.route('https://canvas-fixture.test/loop.webm', route => route.fulfill({
        headers: {'Access-Control-Allow-Origin':'*'}, contentType: 'video/webm', body: Buffer.from(canvasFixture, 'base64')
    }));
    await page.evaluate(() => {
        CBP.app.settings.lyricsTranslation = false;
        const item = Spicetify.Player.data.item;
        item.uri = 'spotify:track:Canvas123';
        item.metadata['canvas.url'] = 'https://canvas-fixture.test/loop.webm';
    });
    await page.keyboard.press('Alt+v');
    await page.locator('#cbp-lyrics [data-source="canvas"] video').waitFor();
    await page.route('https://canvas-fixture.test/pending.webm', async route => {
        await new Promise(resolve => setTimeout(resolve, 600));
        await route.abort().catch(() => {});
    });
    assert.deepEqual(await page.evaluate(async () => {
        const a = CBP.app;
        const state = Spicetify.Player.data;
        state.item.uri = 'spotify:track:LoadingCanvas';
        state.item.metadata['canvas.url'] = 'https://canvas-fixture.test/pending.webm';
        playerEvents.songchange();
        await new Promise(resolve => setTimeout(resolve, 720));
        const old = a.panelArtAbort.signal;
        const loading = a.lyricsPanel.querySelector('.cbp-lyric-art video');
        const started = Boolean(loading?.getAttribute('src'));
        state.item.uri = 'spotify:track:NativeClip';
        state.signals = ['switch-to-audio'];
        playerEvents.songchange();
        const cancelled = old.aborted && loading && !loading.isConnected && !loading.hasAttribute('src');
        for (let i=0; i<50; i++) {
            state.item.uri = 'spotify:track:Skip'+i;
            playerEvents.songchange();
            a.stageHeartbeat();
            await a.refreshLyrics();
            await a.prepareNextLyrics();
        }
        if (a.panelLyricKey || a.panelArtworkKey || a.nextLyrics) throw Error('Started work during skips');
        playerHandlers.error({data:{code:'playback_error'}});
        a.renderClipLog();
        if (!a.clipLog.textContent.includes('playback_error') || calls.length) throw Error('Clip diagnostics changed playback');
        const nativeUncontested = !a.lyricsPanel.querySelector('.cbp-lyric-art video');
        state.item.uri = 'spotify:track:Canvas123';
        state.item.metadata['canvas.url'] = 'https://canvas-fixture.test/loop.webm';
        delete state.signals;
        playerEvents.songchange();
        return [started, cancelled, nativeUncontested];
    }), [true, true, true]);
    await page.locator('#cbp-lyrics [data-source="canvas"] video').waitFor();
    const cover = page.locator('#cbp-lyrics .cbp-lyric-art > img');
    assert.equal(await cover.count(), 1);
    assert.equal(await cover.isVisible(), false);
    await page.locator('#cbp-lyrics video').dispatchEvent('error');
    await cover.waitFor();
    await page.evaluate(() => CBP.app.refreshLyricsArtwork(Spicetify.Player.data.item, true));
    await page.locator('#cbp-lyrics [data-source="canvas"] video').waitFor();
    assert.equal(await cover.isVisible(), false);
    assert.equal(await page.locator('#cbp-lyrics video').evaluate(video => video.muted && video.loop), true);
    await page.waitForFunction(() => document.querySelector('#cbp-lyrics video').paused && CBP.app.lyricsRGB);
    await page.evaluate(() => { Spicetify.Player.isPlaying = () => true; });
    await page.waitForFunction(() => !document.querySelector('#cbp-lyrics video').paused);
    await page.evaluate(() => { Spicetify.Player.isPlaying = () => false; });
    await page.waitForFunction(() => document.querySelector('#cbp-lyrics video').paused);
    await page.evaluate(() => CBP.app.showMenu(true));
    assert.ok(await page.evaluate(() => CBP.app.menu.textContent.includes('CUSTOM BACKGROUND LITE')));
    await page.evaluate(async () => {
        Object.assign(CBP.app.settings,{lyricsDim:0,lyricsBlur:7});
        await CBP.app.render();
        CBP.app.lyricsRGB=[255,255,255];
        CBP.app.applyLyricsPalette();
    });
    assert.deepEqual(await page.evaluate(()=>[getComputedStyle(document.querySelector('#cbp-lyrics video')).filter, getComputedStyle(document.querySelector('#cbp-lyrics')).color]),['blur(7px)','rgb(28, 28, 28)']);
    assert.deepEqual(await page.evaluate(() => {
        const group = key => document.querySelector('[data-setting="'+key+'"]').closest('details').querySelector('summary').textContent;
        const removed = ['lyricsFont','lyricsDelay','lyricsFocus','lyricsSoftness','gapTimer','particles','vinyl','waveScroll','lyricsGlow','lyricsGlass','lyricsGradient'];
        const old = CBP.normalize({lyricsGlow:false,lyricsGradient:false,lyricsGlass:false,lyricsDelay:1000,lyricsFont:40});
        return [group('lyricsTranslationEngine'),group('trackTheme'),group('canvasWallpaper'),group('warmNext'),
            old.lyricsPanelStyle,CBP.normalize({lyricsGlow:true,lyricsGlass:false,lyricsGradient:false}).lyricsPanelStyle,
            removed.some(k=>k in old),[...removed,'lyricsWidth','lyricsOpen','lyricsTranslation'].some(k=>document.querySelector('[data-setting="'+k+'"]'))];
    }),['Панель текста','Фон Spotify','Фон Spotify','Дополнительно',false,true,false,false]);
    const layout = page.locator('select[data-setting="lyricsLayout"]');
    await layout.evaluate(select => { select.closest('details').open = true; });
    const styleToggle = page.locator('[data-setting="lyricsPanelStyle"]');
    await styleToggle.uncheck();
    await page.waitForFunction(()=>!document.querySelector('#cbp-lyrics').classList.contains('has-style'));
    await styleToggle.check();
    await page.waitForSelector('#cbp-lyrics.has-style');
    for (const [mode, expected] of [['below', 'text-first'], ['above', 'art-first'], ['overlay', 'background']]) {
        await layout.selectOption(mode);
        const panel = page.locator('#cbp-lyrics[data-layout="' + mode + '"]');
        await panel.waitFor();
        assert.equal(await cover.isVisible(), false, mode);
        const arrangement = await panel.evaluate(element => {
            const art = element.querySelector('.cbp-lyric-art');
            const list = element.querySelector('.cbp-lines');
            if (getComputedStyle(art).position === 'absolute') return 'background';
            return art.getBoundingClientRect().top < list.getBoundingClientRect().top ? 'art-first' : 'text-first';
        });
        assert.equal(arrangement, expected);
    }
    await page.keyboard.press('Escape');
    const resizeHandle = page.locator('#cbp-lyrics [data-lyrics-resize]');
    const edge = await resizeHandle.boundingBox();
    await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width / 2 - 80, edge.y + edge.height / 2, { steps: 4 });
    await page.mouse.up();
    assert.equal(await resizeHandle.getAttribute('aria-valuenow'), '440');
    await resizeHandle.press('ArrowRight');
    assert.equal(await resizeHandle.getAttribute('aria-valuenow'), '424');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cbp_v2_settings')).lyricsWidth), 424);
    await page.keyboard.press('Alt+v');
    await page.locator('#cbp-lyrics video').waitFor({ state: 'detached' });
    await page.evaluate(async () => {
        const a = CBP.app;
        Object.assign(a.settings, {lyricsTranslation:true, lyricsTranslationEngine:'mymemory', lyricsOnlyTranslation:true,
            lyricsMediaPriority:'cover', lyricsLayout:'above'});
        Spicetify.Player.getProgress=()=>800;
        Spicetify.Player.data.item.uri='spotify:track:Roman';
        Spicetify.Player.isPlaying=()=>true;
        Spicetify.Queue.nextTracks=[];
        Spicetify.CosmosAsync.get=async()=>({lyrics:{language:'ja',syncType:'LINE_SYNCED',lines:[
            {words:'안녕하세요',startTimeMs:'0'}, {words:'私は猫です',startTimeMs:'1000'}
        ]}});
        a.requestRussianTranslation=async()=> 'Перевод';
        a.toggleLyricsPanel();
    });
    await page.waitForFunction(()=>document.querySelectorAll('.cbp-reading:not(:empty)').length===2 ||
        document.querySelector('.cbp-reading-status').textContent.includes('недоступ'),null,{timeout:10000});
    const readings = await page.locator('.cbp-reading').allTextContents();
    assert.match(readings[0],/annyeonghaseyo/);
    assert.match(readings[1],/watashi wa neko desu/);
    await page.locator('.cbp-translation').first().waitFor();
    assert.equal(await page.locator('.cbp-original').first().isVisible(),false);
    assert.equal(await page.locator('.cbp-reading').first().isVisible(),false);
    assert.equal(await page.locator('.cbp-line[aria-current] .cbp-original').textContent(),'안녕하세요');
    await page.evaluate(async()=> {
        const a=CBP.app;
        a.settings.lyricsOnlyTranslation=false;
        Spicetify.Player.getProgress=()=>1200;
        await a.render();
    });
    await page.locator('.cbp-reading').first().waitFor();
    await page.waitForFunction(()=>CBP.app.panelLyricIndex===1);
    await page.mouse.move(0,0);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.cbp-line')).filter==='none' && getComputedStyle(document.querySelector('.cbp-line')).transform==='none');
    assert.deepEqual(await page.evaluate(()=>{
        const css=sel=>getComputedStyle(document.querySelector(sel));
        return [css('.cbp-lyric-art img').animationPlayState,css('.cbp-lyric-art img').animationName,
            css('.cbp-lyric-art').maskImage.includes('gradient'),css('.cbp-lines').backdropFilter.includes('blur'),
            css('#cbp-lyrics').boxShadow.includes('inset'),css('.cbp-line').transform!=='none'];
    }),['running','cbp-cover-pan',true,true,true,false]);
    await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.deepEqual(await page.evaluate(()=>[getComputedStyle(document.querySelector('.cbp-lyric-art img')).animationPlayState,
        !!CBP.app.readingWorker,!!CBP.app.nextLyrics]),['paused',false,false]);
    await page.evaluate(()=>{
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('.cbp-reading').first().waitFor();
    await page.keyboard.press('Alt+v');
    await page.locator('#cbp-lyrics').waitFor({state:'hidden'});
    await page.evaluate(()=>{
        const sidebar=document.createElement('aside');
        sidebar.className='Root__right-sidebar';
        document.querySelector('#main').append(sidebar);
        Object.assign(CBP.app.settings,{lyricsOnlyTranslation:false,lyricsMediaPriority:'canvas',
            canvasWallpaper:true,trackTheme:true,translationMB:1});
        Spicetify.Player.data.item.uri='spotify:track:Stage';
        Spicetify.Player.getProgress=()=>500;
        Spicetify.CosmosAsync.get=async()=>({lyrics:{language:'ru',syncType:'WORD_SYNCED',lines:[
            {words:'Новый день',startTimeMs:0,endTimeMs:2000,wordTimings:[{startTimeMs:0,endTimeMs:1000},{startTimeMs:1000,endTimeMs:2000}]},
            {words:'Привет',startTimeMs:12000}]}});
        Spicetify.Queue.nextTracks=[{contextTrack:{uri:'spotify:track:Warm',metadata:{'canvas.url':'https://canvas-fixture.test/loop.webm'}}}];
    });
    await page.keyboard.press('Alt+v');
    await page.waitForFunction(()=>CBP.app.wallActive && CBP.app.nextLyrics?.warm && document.body.classList.contains('cbp-theme'));
    assert.equal(await page.locator('.Root__right-sidebar').isVisible(),false);
    assert.equal(await page.locator('#cbp-lyrics [data-translation]').isVisible(),false);
    assert.equal(await page.locator('.cbp-dust, #cbp-lyrics select').count(),0);
    assert.equal(await page.locator('[aria-current] .cbp-original span').first().evaluate(n=>n.style.getPropertyValue('--sung')),'50%');
    assert.ok(await page.locator('[aria-current] .cbp-original span').first().evaluate(n=>parseFloat(getComputedStyle(n).bottom)>0));
    await page.evaluate(()=>Spicetify.Player.getProgress=()=>8000);
    await page.locator('.cbp-gap').filter({hasText:'4 с'}).waitFor();
    await page.locator('#cbp-lyrics button[title*="Esc"]').click();
    await page.locator('#cbp-lyrics.stage').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('#cbp-lyrics.stage'));
    await page.evaluate(()=>{
        Spicetify.Player.data.item.uri='spotify:track:Warm';
        delete Spicetify.Player.data.item.metadata['canvas.url'];
    });
    await page.waitForFunction(()=>CBP.app.panelLyricKey==='spotify:track:Warm' && CBP.app.wallVideo?.src.startsWith('blob:'));
    await page.evaluate(async()=>{
        const a=CBP.app;
        Object.assign(a.settings,{canvasWallpaper:false,lyricsMediaPriority:'cover'});
        await a.render();
        for(let i=0;i<110;i++) a.rememberTranslation('test-'+i,'A'.repeat(10000));
    });
    assert.ok(await page.evaluate(()=>CBP.app.translationCacheBytes<=1024*1024 && !CBP.app.translationCache.has('test-0')));
    await page.waitForFunction(()=>!CBP.app.wallActive);
    assert.deepEqual(await page.evaluate(()=>{
        const a=CBP.app;
        return [a.wall.width,a.wall.height,!!a.detachWall,!!a.wallVideo];
    }),[0,0,false,false],'Wallpaper releases pixels and frame callbacks');

    assert.equal(await page.locator('.cbp-lyric-art img').evaluate(img=>getComputedStyle(img).animationName),'cbp-cover-pan');
    await page.keyboard.press('Alt+v');
    await page.locator('.Root__right-sidebar').waitFor({state:'attached'});
    assert.equal(await page.locator('#cbp-lyrics .cbp-line').count(),0);
    assert.equal(await page.evaluate(()=>CBP.app.lyricRows.length),0);
    await page.waitForFunction(()=>!CBP.app.translationCacheDirty);
    assert.equal(await page.evaluate(async()=>{
        const a=CBP.app, original=window.setTimeout;
        let release;
        try {
            window.setTimeout=(fn,delay)=>{if(delay===30000)release=fn;else return original(fn,delay);};
            a.scheduleCacheRelease();
        } finally { window.setTimeout=original; }
        release();
        if(a.translationCache || a.translationCachePromise || a.translationCacheBytes) return false;
        return (await a.getTranslationCache()).get('test-109')?.text.length===10000;
    }),true,'Idle cache can be restored from IndexedDB');
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.Root__right-sidebar')).display!=='none');
    assert.equal(await page.evaluate(()=>{
        const p=Spicetify.Player, data=p.data;
        p.origin={_state:data};p.data=null;
        const uri=CBP.app.panelItem()?.uri;
        p.data=data;delete p.origin;
        return uri;
    }),'spotify:track:Warm');
    assert.equal(await page.evaluate(async()=>{
        let attempts=0;
        Spicetify.CosmosAsync.get=async()=>{
            if (++attempts===1) throw Error('player starting');
            return {lyrics:{language:'en',lines:[{words:'Ready'}]}};
        };
        return (await CBP.app.currentLyricsData('spotify:track:Warm',new AbortController().signal)).lines[0].text;
    }),'Ready');
    await page.evaluate(async()=>{
        const a=CBP.app;
        Object.assign(a.settings,{lyricsTranslation:false,lyricsOpen:true});
        Spicetify.Player.data.item.uri='spotify:track:Timed';
        Spicetify.Player.getProgress=()=>1350;
        Spicetify.Queue.nextTracks=[];
        window.spotifyFetches=0;
        Spicetify.CosmosAsync.get=async()=>{
            spotifyFetches++;
            return {lyrics:{syncType:'LINE_SYNCED',language:'en',lines:[{startTimeMs:1000,words:'Only lines'}]}};
        };
        window.putTiming=async(id,uri,expires=Date.now()+60000)=>{
            const cache=await caches.open('SpicyLyrics_LyricsStore_g1');
            const syllable=(Text,StartTime,EndTime,IsPartOfWord=false)=>({Text,StartTime,EndTime,IsPartOfWord});
            const data={Type:'Syllable',uri,Language:'en',Content:[{Lead:{Syllables:[
                syllable('Hel',1,1.2,true),syllable('lo',1.2,1.5),syllable('world',2,3)
            ]}}]};
            await cache.put('/'+id,new Response(JSON.stringify({CacheVersion:7,ExpiresAt:expires,Content:data})));
        };
        await putTiming('Timed','spotify:track:Timed',Date.now()-1);
        await a.render();
    });
    await page.locator('.cbp-timing').filter({hasText:'Spotify · по строкам'}).waitFor();
    assert.equal(await page.locator('.cbp-original span').count(),0);
    await page.evaluate(()=>putTiming('Timed','spotify:track:Timed'));
    await page.locator('.cbp-timing').filter({hasText:'Spicy Lyrics'}).waitFor({timeout:5000});
    assert.equal(await page.locator('.cbp-original').textContent(),'Hello world');
    assert.deepEqual(await page.locator('.cbp-original span').evaluateAll(nodes=>nodes.map(n=>n.fill)),[100,50,0]);
    await page.evaluate(async()=>{
        await putTiming('Other','spotify:track:Timed');
        Spicetify.Player.data.item.uri='spotify:track:Other';
    });
    await page.locator('.cbp-original').filter({hasText:'Only lines'}).waitFor();
    await page.evaluate(()=>Spicetify.Player.data.item.uri='spotify:track:Timed');
    await page.locator('.cbp-timing').filter({hasText:'Spicy Lyrics'}).waitFor();
    assert.equal(await page.evaluate(()=>spotifyFetches),2);
    assert.equal(await page.evaluate(() => {
        for (const ranges of [
            [[0, 100], [100, 200], [350, 600], [900, 1100]],
            [[0, 600], [100, 200], [350, 600], [900, 900]]
        ]) {
            const row = document.createElement('span');
            for (const [begin, finish] of ranges) {
                const syllable = Object.assign(document.createElement('span'), {begin, finish});
                row.append(syllable);
            }
            for (const ms of [330, 1000, 1500, 475, 0, 900, 901, 150]) {
                CBP.app.paintBeats(row, ms);
                const fills = Array.from(row.children, el => el.fill);
                const expected = ranges.map(([begin, finish]) =>
                    Math.min(1, Math.max(0, (ms - begin) / Math.max(1, finish - begin))) * 100);
                if (!fills.every((fill, i) => fill === expected[i])) return false;
            }
        }
        return true;
    }), true, 'Syllable fill matches full traversal after forward and backward seeks');
    console.log('Spicy Lyrics syllables, late cache, track isolation and line-only fallback passed');
    console.log('Karaoke, countdown, Russian lyrics, sidebar, fullscreen, queue Canvas, theme and cache passed');
    console.log('Romanization, translation-only, lyric timing, visual effects and visibility passed');
    await page.reload();
    await page.evaluate(()=>{
        document.querySelector('#main').replaceChildren();
        localStorage.setItem('cbp_v2_settings',JSON.stringify({
            hidePodcasts:true,hideRecommendations:true,hideStore:true,coverRadius:6,coverScale:87,cards:.35
        }));
        window.Spicetify={LocalStorage:{get:k=>localStorage.getItem(k),set:(k,v)=>localStorage.setItem(k,v)},
            showNotification:()=>{},Topbar:{Button:class{}},Player:{data:{},isPlaying:()=>false}};
    });
    await page.addScriptTag({content:source});
    await page.waitForFunction(()=>window.CBP?.app.homeObserver);
    const mountHome=()=>page.evaluate(()=>{
        document.querySelector('#main').innerHTML='<main class="Root__main-view"><div data-testid="home-page">'
            +'<button id="music">Музыка</button><button id="pod">Подкасты</button><button id="book">Аудиокниги</button>'
            +'<section data-shelf="carousel" aria-label="Только для тебя, Имя" id="personal">Миксы</section>'
            +'<section id="rec"><h2>Рекомендации</h2></section><section id="recent"><h2>Недавние</h2></section>'
            +'<a id="store" href="/store">Магазин</a><img data-testid="card-image" style="border-radius:17px"></div></main>';
    });
    for(let i=0;i<2;i++){
        await mountHome();
        await page.waitForFunction(()=>document.querySelectorAll('[data-cbp-hide-chip]').length===2);
        assert.deepEqual(await page.evaluate(()=>['music','pod','book','rec','recent','store','personal'].map(id=>
            getComputedStyle(document.getElementById(id)).display==='none')),[false,true,true,true,false,true,true]);
    }
    assert.deepEqual(await page.evaluate(()=>[
        'coverScale' in CBP.app.settings,'coverRadius' in CBP.app.settings,
        document.querySelector('#cbp-studio').textContent.includes('Карточки'),
        getComputedStyle(document.querySelector('[data-testid="card-image"]')).borderRadius,CBP.app.settings.cards
    ]),[false,false,false,'17px',.35]);
    await page.evaluate(()=>document.querySelector('[data-studio="reset-interface"]').click());
    await page.waitForFunction(()=>!document.querySelector('[data-cbp-hide-chip],[data-cbp-hide-section]'));
    assert.equal(await page.locator('#store').isVisible(),true);
    console.log('Saved home filters on late mount, remount and reset, native cover sizing passed');
    assert.deepEqual(errors,[]);console.log(result.join('\n'));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

