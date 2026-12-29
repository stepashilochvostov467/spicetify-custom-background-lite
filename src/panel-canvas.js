    const panelMediaURL=value=>{
        if(typeof value!=='string')return '';
        if(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/i.test(value))return value;
        if(value.startsWith('spotify:image:'))return 'https://i.scdn.co/image/'+value.slice(14);
        try{const url=new URL(value);return ['https:','blob:'].includes(url.protocol)?url.href:'';}catch{return '';}
    };
    function panelMediaEvent(target,event,signal) {
        return new Promise((resolve,reject)=>{
            const cleanup=()=>{clearTimeout(timer);target.removeEventListener(event,done);target.removeEventListener('error',fail);signal.removeEventListener('abort',fail);};
            const done=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(Error('Media unavailable'));};
            const timer=setTimeout(fail,12000);
            if(signal.aborted){fail();return;}
            target.addEventListener(event,done,{once:true});target.addEventListener('error',fail,{once:true});signal.addEventListener('abort',fail,{once:true});
        });
    }
    Object.assign(APP,{
        sampleLyricsPalette(source) {
            try {
                if (!this.paletteContext) {
                    const canvas = document.createElement('canvas');
                    canvas.width = canvas.height = 16;
                    this.paletteContext = canvas.getContext('2d', {willReadFrequently:true});
                }
                const ctx = this.paletteContext;
                ctx.clearRect(0, 0, 16, 16);
                ctx.drawImage(source, 0, 0, 16, 16);
                const bytes = ctx.getImageData(0, 0, 16, 16).data;
                const rgb = [0, 0, 0];
                for (let i = 0; i < bytes.length; i += 4) {
                    for (let c = 0; c < 3; c++) rgb[c] += bytes[i + c] / 256;
                }
                this.lyricsRGB = rgb;
                this.applyLyricsPalette();
                return true;
            } catch { this.paletteContext = null; return false; }
        },
        applyLyricsPalette() {
            const rgb = this.lyricsRGB || [23, 27, 36];
            const darkInk = this.settings.lyricsLayout === 'overlay'
                && luminance(rgb.map(c => c * (1 - this.settings.lyricsDim / 100))) > .2;
            const style = this.lyricsPanel.style;
            const low = Math.min(...rgb), range = Math.max(...rgb) - low;
            const glow = rgb.map(c => range < 8 ? 155 + c * .35 : 74 + 181 * (c - low) / range);
            style.setProperty('--panel-glow', hex(glow));
            style.setProperty('--sing-color',hex(glow.map(c=>darkInk?c*.42:60+c*.76)));
            const theme = this.settings.trackTheme && Boolean(this.lyricsRGB);
            document.body.classList.toggle('cbp-theme',theme);
            document.body.style.setProperty('--cbp-track',theme?hex(glow):'#1ed760');
            document.body.style.setProperty('--cbp-ink',hex(glow.map(c=>155+c*.39)));
            style.setProperty('--panel-text', hex(rgb.map(c => darkInk ? c * .11 : 224 + c * .12)));
            style.setProperty('--panel-highlight', darkInk ? '#000' : '#fff');
            style.setProperty('--panel-row', darkInk ? '#ffffff45' : '#0004');
        },
        clearLyricsArtwork() {
            this.lyricsRGB = null;
            this.applyLyricsPalette();
            this.panelArtAbort?.abort();
            this.lyricsPanel.querySelector('.cbp-lyric-art').replaceChildren();
            this.syncWall();
        },
        async refreshLyricsArtwork(item, force) {
            if (this.trackTimer) return;
            const uri = item?.uri ?? '';
            const preference = this.settings.lyricsMediaPriority;
            const wantsVideo = (this.settings.canvasWallpaper || (this.settings.lyricsOpen && preference !== 'cover')) &&
                !this.hasNativeClip();
            const key = uri + ':' + preference + ':' + wantsVideo;
            this.lyricsPanel.classList.toggle('cover-only',preference==='cover');
            if (!force && key === this.panelArtworkKey) return;
            this.panelArtworkKey = key;
            this.clearLyricsArtwork();
            const controller = new AbortController();
            this.panelArtAbort = controller;
            const { signal } = controller;
            const art = this.lyricsPanel.querySelector('.cbp-lyric-art');
            art.dataset.source = 'cover';
            const meta = item?.metadata ?? {};
            const cover = panelMediaURL(meta.image_xlarge_url || meta.image_large_url || meta.image_url || item?.album?.images?.[0]?.url);
            if (cover) {
                const image = new Image();
                image.alt = '';
                image.crossOrigin = 'anonymous';
                image.onerror = () => {
                    if (signal.aborted) return;
                    image.onerror = null;
                    image.removeAttribute('crossorigin');
                    image.src = cover;
                };
                image.onload = () => {
                    if (!signal.aborted && art.dataset.source === 'cover') this.sampleLyricsPalette(image);
                };
                image.src = cover;
                signal.addEventListener('abort', () => {
                    image.onload = image.onerror = null;
                    image.removeAttribute('src');
                }, {once:true});
                art.append(image);
            }
            if (!wantsVideo || !/^spotify:track:[a-zA-Z0-9]+$/.test(uri)) return;
            try {
                const warm = this.settings.warmNext && (this.nextLyrics?.uri===uri ? this.nextLyrics.warm :
                    this.wallNext?.uri===uri && this.wallNext.warm);
                if (warm) {
                    const urls = warm.parts.map(part=>URL.createObjectURL(part));
                    try {
                        await this.playLyricsCanvas(art,signal,urls[0],null,false,warm.mime ? {urls,mime:warm.mime} : null);
                        return;
                    } catch { if(signal.aborted) return; }
                    finally { urls.forEach(url=>URL.revokeObjectURL(url)); }
                }
                let canvas = { url: meta['canvas.url'], fileId: meta['canvas.fileId'], type: meta['canvas.type'] };
                const graphql = Spicetify.GraphQL;
                if (!canvas.url && !canvas.fileId && graphql?.Definitions?.canvas && graphql.Request) {
                    const deadline = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
                    const result = await racePanelRequest(graphql.Request(graphql.Definitions.canvas, { trackUri: uri }), deadline);
                    canvas = result?.data?.trackUnion?.canvas;
                }
                if (signal.aborted || !canvas || (canvas.type && !/^VIDEO/i.test(canvas.type))) return;
                const url = panelMediaURL(canvas.url);
                if (url.startsWith('https:')) {
                    try {
                        try {
                            await this.playLyricsCanvas(art, signal, url, null, true);
                        } catch {
                            signal.throwIfAborted();
                            await this.playLyricsCanvas(art, signal, url);
                        }
                        return;
                    } catch {
                        if (signal.aborted) return;
                    }
                }
                if (canvas.fileId && typeof MediaSource !== 'undefined') {
                    await this.playLyricsCanvas(art, signal, '', canvas.fileId);
                }
            } catch {
                // The cover remains visible when Canvas is unavailable.
            }
        },
        async playLyricsCanvas(art, signal, url, fileId, cors = false, prepared = null) {
            const plan = prepared || (fileId ? await this.getPanelCanvasPlan(fileId, signal) : null);
            signal.throwIfAborted();
            const deadline = plan?.requestSignal ?? AbortSignal.any([signal, AbortSignal.timeout(12000)]);
            const video = document.createElement('video');
            video.muted = video.loop = video.playsInline = true;
            video.hidden = true;
            if (cors) video.crossOrigin = 'anonymous';
            const media = plan ? new MediaSource() : null;
            const source = media ? URL.createObjectURL(media) : url;
            let disposed = false;
            const dispose = () => {
                if (disposed) return;
                disposed = true;
                signal.removeEventListener('abort', dispose);
                document.removeEventListener('visibilitychange', syncVisibility);
                if (this.syncLyricsCanvas === syncVisibility) this.syncLyricsCanvas = null;
                video.pause();
                video.removeAttribute('src');
                video.load();
                video.remove();
                if (media) URL.revokeObjectURL(source);
                if (!signal.aborted) art.dataset.source = 'cover';
                this.syncWall();
            };
            let sampleAt = 0;
            const syncVisibility = () => {
                if (disposed) return;
                if (this.panelPaused()) {
                    if (!video.paused) video.pause();
                    return;
                }
                if (video.paused) video.play().catch(error => {
                    if (error.name !== 'AbortError') dispose();
                });
                if (Date.now() >= sampleAt) sampleAt = this.sampleLyricsPalette(video) ? Date.now() + 2000 : Infinity;
            };
            signal.addEventListener('abort', dispose, { once: true });
            try {
                const ready = panelMediaEvent(video, 'loadeddata', deadline);
                ready.catch(() => {});
                const opened = media ? panelMediaEvent(media, 'sourceopen', deadline) : null;
                art.append(video);
                video.src = source;
                if (plan) {
                    await opened;
                    const buffer = media.addSourceBuffer(plan.mime);
                    let bytes = 0;
                    for (const segment of plan.urls) {
                        const response = await fetch(segment, { signal: deadline, credentials: 'omit' });
                        if (!response.ok) throw Error('Canvas segment unavailable');
                        const data = await response.arrayBuffer();
                        bytes += data.byteLength;
                        if (bytes > 20 * 1024 * 1024) throw Error('Canvas too large');
                        buffer.appendBuffer(data);
                        await panelMediaEvent(buffer, 'updateend', deadline);
                    }
                    if (media.readyState === 'open') media.endOfStream();
                }
                await ready;
                signal.throwIfAborted();
                video.hidden = false;
                art.dataset.source = 'canvas';
                video.addEventListener('error', dispose, { once: true });
                document.addEventListener('visibilitychange', syncVisibility);
                this.syncLyricsCanvas = syncVisibility;
                this.syncWall();
                sampleAt = this.sampleLyricsPalette(video) ? Date.now() + 2000 : Infinity;
                syncVisibility();
            } catch (error) {
                dispose();
                throw error;
            }
        },
        async getPanelAccessToken() {
            let token;try{token=Spicetify.Platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;}catch{}
            if(!token){
                let provider,timer;try{provider=Spicetify.Platform?.Registry?.resolve?.(Symbol.for('TokenProvider'));}catch{}
                provider??=Spicetify.Platform?.AuthorizationAPI?._tokenProvider;
                try{token=(await Promise.race([provider?.getToken?.(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Token timeout')),3000))]))?.accessToken;}finally{clearTimeout(timer);}
            }
            return token;
        },
        async getPanelCanvasPlan(fileId,signal) {
            if(!/^[a-zA-Z0-9_-]{8,160}$/.test(fileId||''))throw Error('Invalid Canvas id');
            const endpoint=`https://spclient.wg.spotify.com/manifests/v9/json/sources/${fileId}/options/supports_drm`;
            const token=await this.getPanelAccessToken();
            if(!token||signal.aborted)throw Error('Canvas unavailable');
            const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
            const response=await fetch(endpoint,{headers:{Authorization:'Bearer '+token},signal:requestSignal});if(!response.ok)throw Error('Canvas manifest unavailable');
            const manifest=await response.json(),part=manifest.contents?.[0],base=manifest.base_urls?.[0];
            if(!part||!base||!manifest.initialization_template||!manifest.segment_template)throw Error('Invalid canvas manifest');
            const profiles=(part.profiles||[]).filter(profile=>{
                const mime=profile.mime_type||'video/'+profile.file_type;
                return profile.video_codec&&/^video\/(webm|mp4)$/.test(mime)
                    &&MediaSource.isTypeSupported(mime+'; codecs="'+profile.video_codec+'"');
            });
            const webm=profiles.filter(profile=>(profile.mime_type||'video/'+profile.file_type)==='video/webm');
            const supported=webm.length?webm:profiles;
            supported.sort((a,b)=>a.video_height-b.video_height);
            const profile=supported.find(candidate=>candidate.video_height>=480)||supported.at(-1);
            if(!profile)throw Error('No playable Canvas');
            const mime=(profile.mime_type||'video/'+profile.file_type)+'; codecs="'+profile.video_codec+'"';
            const variables={...part,...profile,file_type:profile.file_type||mime.split(/[\/;]/)[1]};
            const build=(template,time=0)=>new URL(template.replace(/{{(\w+)}}/g,(token,key)=>{
                if(key==='profile_id')return profile.id;
                if(key==='segment_timestamp')return time;
                return variables[key]??token;
            }),base).href;
            const step=Number(part.segment_length)*1000,start=Number(part.start_time_millis),end=Number(part.end_time_millis);
            if(!(step>0&&end>start&&end-start<=60000))throw Error('Canvas bounds invalid');
            const urls=[build(manifest.initialization_template)];for(let t=start;t<end;t+=step){if(urls.length>60)throw Error('Canvas too large');urls.push(build(manifest.segment_template,Math.round(t/1000)));}
            if(urls.some(url=>new URL(url).protocol!=='https:'))throw Error('Invalid media URL');
            return {urls,mime,requestSignal};
        }
    });
