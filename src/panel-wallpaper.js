    Object.assign(APP,{
        usesGlobalArt() {
            return this.settings.canvasWallpaper || this.settings.trackTheme;
        },
        syncWall() {
            const s = this.settings;
            const video = s.canvasWallpaper && this.lyricsPanel.querySelector('.cbp-lyric-art[data-source=canvas] video:not([hidden])');
            const active = Boolean(video);
            if (this.wallActive !== active) {
                this.wallActive = active;
                this.wall.hidden = !active;
                this.syncBackgroundPlayback();
            }
            const styleKey = active && !this.image
                ? [s.dim, s.cards, s.centerDim, s.centerBlur, s.playerDim, s.playerBlur].join(':') : '';
            if (this.wallStyleKey !== styleKey) {
                this.wallStyleKey = styleKey;
                this.wallCSS.textContent = styleKey ? baseStyles(Math.max(.45, s.dim), s.cards) + this.glassCSS(s) : '';
            }
            if (active) this.wall.style.filter = (s.blur ? 'blur(' + s.blur + 'px) ' : '') +
                'brightness(' + (1 - Math.max(.25, s.dim)) + ')';
            if (this.wallVideo === video) return;
            this.detachWall?.();
            this.wallVideo = video;
            if (!video) {
                this.wall.width = this.wall.height = 0;
                return;
            }
            const scale = Math.min(1, 1080 / Math.max(video.videoWidth, video.videoHeight));
            this.wall.width = Math.max(1, Math.round(video.videoWidth * scale));
            this.wall.height = Math.max(1, Math.round(video.videoHeight * scale));
            const ctx = this.wall.getContext('2d');
            // Copy decoded frames once, independently of the monitor refresh rate.
            const native = typeof video.requestVideoFrameCallback === 'function';
            let pending = null, last = -1;
            const stop = () => {
                if (pending === null) return;
                if (native) video.cancelVideoFrameCallback(pending);
                else clearTimeout(pending);
                pending = null;
            };
            const schedule = () => {
                if (pending !== null || video.paused || document.hidden || video !== this.wallVideo) return;
                pending = native ? video.requestVideoFrameCallback(paint) : setTimeout(paint, 1000 / 30);
            };
            const paint = (_, frame) => {
                pending = null;
                if (video !== this.wallVideo || document.hidden) return;
                const time = frame?.mediaTime ?? video.currentTime;
                if (video.readyState >= 2 && last !== time) {
                    ctx.drawImage(video, 0, 0, this.wall.width, this.wall.height);
                    last = time;
                }
                schedule();
            };
            video.addEventListener('playing', schedule);
            video.addEventListener('pause', stop);
            this.detachWall = () => {
                stop();
                video.removeEventListener('playing', schedule);
                video.removeEventListener('pause', stop);
                this.detachWall = null;
            };
            paint();
        },
        clearWallpaperQueue() {
            this.wallNext?.artController?.abort();
            this.wallNext = null;
        },
        async warmWallpaperQueue() {
            const generation = this.trackGeneration;
            const now = Date.now();
            if (this.trackTimer || this.wallChecking || now < this.wallCheckAt) return;
            this.wallCheckAt = now + 2000;
            if (this.hasNativeClip()) return;
            const currentUri = this.panelItem()?.uri;
            this.wallChecking = true;
            try {
                const queue = await Spicetify.Platform?.PlayerAPI?.getQueue?.();
                if (document.hidden || this.settings.lyricsOpen || !this.settings.canvasWallpaper ||
                    generation !== this.trackGeneration || currentUri !== this.panelItem()?.uri || this.hasNativeClip()) return;
                const entry = queue?.queued?.[0] ?? queue?.nextUp?.[0] ?? Spicetify.Queue?.nextTracks?.[0];
                const item = entry?.contextTrack ?? entry;
                const uri = item?.uri;
                if (uri === this.wallNext?.uri) return;
                this.clearWallpaperQueue();
                if (/^spotify:track:[a-zA-Z0-9]+$/.test(uri) && uri!==this.panelItem()?.uri) {
                    this.wallNext = {uri};
                    this.warmCanvas(this.wallNext,item);
                }
            } catch { /* Queue is not ready yet. */ }
            finally { this.wallChecking=false; }
        },
        async warmCanvas(next,item) {
            if (this.hasNativeClip() || !this.settings.warmNext || (this.settings.lyricsMediaPriority==='cover' && !this.settings.canvasWallpaper)) return;
            const controller=next.artController=new AbortController();
            const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(18000)]);
            try {
                const meta=item?.metadata || {};
                let info={url:meta['canvas.url'],fileId:meta['canvas.fileId'],type:meta['canvas.type']};
                const gql=Spicetify.GraphQL;
                if (!info.url && !info.fileId && gql?.Definitions?.canvas) {
                    const res=await racePanelRequest(gql.Request(gql.Definitions.canvas,{trackUri:next.uri}),signal);
                    info=res?.data?.trackUnion?.canvas;
                }
                if(!info || (info.type && !/^VIDEO/i.test(info.type))) return;
                const direct=panelMediaURL(info.url);
                const plan=direct.startsWith('https:') ? {urls:[direct]} : info.fileId && await this.getPanelCanvasPlan(info.fileId,signal);
                if(!plan) return;
                const parts=[];
                let bytes=0;
                for(const url of plan.urls) {
                    const response=await fetch(url,{signal,credentials:'omit'});
                    if(!response.ok) return;
                    const blob=await response.blob();
                    bytes+=blob.size;
                    if(bytes>20*1024*1024) return;
                    parts.push(blob);
                }
                if (!signal.aborted) next.warm={parts,mime:plan.mime};
            } catch { /* Normal Canvas resolution is still available. */ }
        }
    });
