    Object.assign(DEFAULT_EXTRA, {
        karaoke: true, approximateBeats: false, replaceSidebar: true,
        trackTheme: false, canvasWallpaper: false, warmNext: true, translationMB: 10
    });
    LIMITS.translationMB = [1, 500];
    Object.assign(APP, {
        initStage() {
            const panel = this.lyricsPanel;
            const full = document.createElement('button');
            full.textContent = '⛶';
            full.title = 'На весь экран · Esc для выхода';
            full.setAttribute('aria-label',full.title);
            panel.querySelector('[data-close]').before(full);
            full.onclick = () => this.setStage(!panel.classList.contains('stage'));
            document.addEventListener('keydown', e => {
                if (e.key === 'Escape' && panel.classList.contains('stage')) {
                    e.preventDefault(); e.stopImmediatePropagation(); this.setStage(false);
                }
            }, true);
            document.addEventListener('fullscreenchange', () => {
                if (!document.fullscreenElement && this.nativeStage) this.setStage(false);
            });
            this.gapLabel = document.createElement('div');
            this.gapLabel.className = 'cbp-gap';
            this.gapLabel.hidden = true;
            this.timingLabel = document.createElement('small');
            this.timingLabel.className = 'cbp-timing';
            panel.querySelector('header').after(this.timingLabel,this.gapLabel);
            const css = document.createElement('style');
            css.textContent = STAGE_CSS;
            document.head.append(css);
            this.wallCSS = document.createElement('style');
            document.head.append(this.wallCSS);
            this.wall = document.createElement('canvas');
            this.wall.id = 'cbp-wall';
            this.wall.hidden = true;
            document.body.prepend(this.wall);
            this.clipEvents = [];
            this.trackGeneration = 0;
            Spicetify.Player?.addEventListener?.('songchange', () => {
                if (this.settings) this.scheduleTrackChange();
            });
            // Observe errors without changing native playback.
            const listen = () => {
                const events = Spicetify.Platform?.PlayerAPI?._events;
                if (!events?.addListener || this.clipListener) return;
                this.clipListener = event => {
                    const code = event?.data?.code ?? event?.code;
                    this.recordClipEvent(code === 'playback_error' ? code : 'player-error');
                };
                events.addListener('error', this.clipListener);
            };
            listen();
            Spicetify.Events?.platformLoaded?.on?.(listen);
            this.stageHeartbeat = () => {
                if (document.hidden || !this.settings || this.trackTimer) return;
                const s = this.settings;
                const replace = s.lyricsOpen && !panel.hidden && s.replaceSidebar;
                const nativeClip = Boolean((replace || this.nextLyrics || this.wallNext) && this.hasNativeClip());
                if (replace) this.syncNativeSidebar(nativeClip);
                if (nativeClip) {
                    this.clearWallpaperQueue();
                    if (this.nextLyrics) this.dropNextLyrics();
                }
                if (!this.settings.lyricsOpen && this.usesGlobalArt()) {
                    this.refreshLyricsArtwork(this.panelItem());
                    this.syncLyricsCanvas?.();
                    if (s.canvasWallpaper && s.warmNext) this.warmWallpaperQueue();
                }
            };
            document.addEventListener('visibilitychange', () => this.syncStageHeartbeat());
        },
        syncStageHeartbeat() {
            const active = !document.hidden && this.settings &&
                (this.settings.lyricsOpen || this.usesGlobalArt());
            if (!active) {
                clearInterval(this.stageInterval);
                this.stageInterval = null;
                if (document.hidden) this.clearWallpaperQueue();
                return;
            }
            this.stageHeartbeat();
            this.stageInterval ??= setInterval(this.stageHeartbeat, 750);
        },
        recordClipEvent(type) {
            const mode = this.hasNativeClip() ? 'видео' : 'нет сигнала видео';
            this.clipEvents.push(Math.round(performance.now()) + ' мс #' + this.trackGeneration + ' ' + type + ' ' + mode);
            if (this.clipEvents.length > 100) this.clipEvents.shift();
            if (this.clipLog?.open) this.renderClipLog();
        },
        renderClipLog() {
            this.clipLog.querySelector('pre').textContent = this.clipEvents.slice().reverse().join('\n') || 'Событий пока нет';
        },
        scheduleTrackChange() {
            clearTimeout(this.trackTimer);
            const generation = ++this.trackGeneration;
            const uri = this.panelItem()?.uri;
            this.recordClipEvent('смена');
            document.body.classList.remove('cbp-replace');
            this.trackTimer = setTimeout(() => {
                if (generation !== this.trackGeneration) return;
                this.trackTimer = null;
                if (uri !== this.panelItem()?.uri) return this.scheduleTrackChange();
                this.recordClipEvent('пауза 650 мс прошла');
                if (document.hidden) return;
                if (this.settings.lyricsOpen) {
                    this.syncNativeSidebar();
                    void this.refreshLyrics();
                } else if (this.usesGlobalArt()) {
                    void this.refreshLyricsArtwork(this.panelItem());
                }
            }, 650);
            this.panelLyricAbort?.abort();
            this.cancelPanelTranslation();
            const cached = this.nextLyrics;
            this.dropNextLyrics();
            if (uri && cached?.uri === uri && cached.data) this.nextLyrics = cached;
            const wall = this.wallNext;
            this.clearWallpaperQueue();
            if (uri && wall?.uri === uri && wall.warm) this.wallNext = wall;
            this.wallCheckAt = 0;
            if (this.panelArtworkKey) this.clearLyricsArtwork();
            this.panelArtworkKey = this.panelLyricKey = null;
            this.panelLyricLines = [];
            this.lyricRows = [];
            this.panelLyricIndex = -1;
            this.stopReading();
            this.lyricsPanel.querySelector('.cbp-lines').replaceChildren();
            this.gapLabel.hidden = true;
            this.timingLabel.textContent = '';
            this.lyricsPanel.querySelector('.cbp-lyric-status').textContent = '';
        },
        setStage(on) {
            const panel = this.lyricsPanel;
            panel.classList.toggle('stage',on);
            if (on && panel.requestFullscreen) {
                panel.requestFullscreen().then(()=>{this.nativeStage=true;}).catch(()=>{});
            } else if (!on) {
                this.nativeStage=false;
                if(document.fullscreenElement===panel) document.exitFullscreen().catch(()=>{});
            }
            this.schedulePanelAnchor();
        },
        syncTranslationButton() {
            const ru = /^ru(?:-|$)/.test(this.panelLyricLanguage);
            this.lyricsPanel.querySelector('[data-translation]').hidden = ru;
        },
        playingNativeVideo() {
            const player = Spicetify.Player;
            const state = player?.data ?? player?.origin?._state;
            return state?.signals?.includes?.('switch-to-audio') === true;
        },
        hasNativeClip() {
            if (this.playingNativeVideo()) return true;
            const labels = ['Переключиться на аудиорежим','Switch to audio'];
            try {
                const label = Spicetify.Locale?.get?.('npv.song-videos.switch-to-audio');
                if (label) labels.push(label);
            } catch { /* Locale can be unavailable during startup. */ }
            const scope = ':is(#Desktop_PanelContainer_Id,.Root__right-sidebar,[data-testid="right-sidebar"],.Root__now-playing-bar,[data-testid="now-playing-bar"]) button';
            return [...document.querySelectorAll(scope)].some(button =>
                labels.includes(button.getAttribute('aria-label')) || labels.includes(button.textContent.trim()));
        },
        syncNativeSidebar(nativeClip) {
            const replace = !this.trackTimer && this.settings.lyricsOpen && this.settings.replaceSidebar;
            const video = replace && (nativeClip ?? this.hasNativeClip());
            document.body.classList.toggle('cbp-replace', Boolean(replace && !video));
        },
        renderStage() {
            const s = this.settings;
            const p = this.lyricsPanel;
            if (!s.lyricsOpen && p.classList.contains('stage')) this.setStage(false);
            this.syncNativeSidebar();
            p.classList.toggle('karaoke', s.karaoke);
            if (this.cacheLimit !== s.translationMB) {
                this.cacheLimit = s.translationMB;
                if (this.translationCache) {
                    const before = this.translationCache.size;
                    this.trimTranslationCache(this.translationCache);
                    if (this.translationCache.size < before) this.saveTranslationCache(this.translationCache);
                }
            }
            if (!s.warmNext && this.nextLyrics) {
                this.nextLyrics.artController?.abort();
                this.nextLyrics.warm = null;
            }
            if (!s.warmNext || !s.canvasWallpaper || s.lyricsOpen) this.clearWallpaperQueue();
            if (!s.lyricsOpen && !this.usesGlobalArt() && this.panelArtworkKey) {
                this.clearLyricsArtwork(); this.panelArtworkKey = null;
            }
            this.syncStageHeartbeat();
            this.applyLyricsPalette();
            this.syncWall();
        },
        updateKaraoke(ms,index,previous) {
            const lines = this.panelLyricLines || [];
            const line = lines[index], next = lines[index+1];
            if (previous !== index) {
                cancelAnimationFrame(this.beatFrame);
                this.beatFrame=0;
                const old = lines[previous];
                if (old && this.lyricRows[previous]) {
                    const prev=this.lyricRows[previous].querySelector('.cbp-original');
                    prev.timingReady=false;
                    prev.textContent=old.text;
                }
            }
            const validEnd = line?.end > line?.start && (!next || line.end <= next.start);
            const end = line ? (validEnd ? line.end : Math.min(next?.start ?? Infinity,
                line.start + Math.max(2200,Math.min(9000, line.text.length*140)))) : 0;
            const gap = next?.start != null && next.start-end >= 4500 && ms>=end && ms<next.start;
            if (this.gapLabel.hidden === gap) this.gapLabel.hidden = !gap;
            if (gap) {
                const text = '♫  '+(index<0?'Вступление':'Проигрыш')+' · '+Math.ceil((next.start-ms)/1000)+' с';
                if (this.gapLabel.textContent !== text) this.gapLabel.textContent = text;
            }
            if (!line) return;
            const original = this.lyricRows[index].querySelector('.cbp-original');
            if (!this.settings.karaoke) {
                original.timingReady=false;
                if (original.childElementCount) original.textContent = line.text;
                return;
            }
            if (original.approximate !== this.settings.approximateBeats || !original.timingReady) {
                original.approximate = this.settings.approximateBeats;
                original.timingReady = true;
                const parts = timedParts(line,original.approximate,end);
                original.textContent = parts.length ? '' : line.text;
                for (const part of parts) {
                    const el=document.createElement('span');
                    el.textContent=part.word;
                    el.begin=part.begin;
                    el.finish=part.finish;
                    original.append(el);
                }
            }
            this.paintBeats(original,ms);
            this.animateBeats(original);
        }
    });
    const STAGE_CSS = `
        /* The clip's cinema view shares the grid with Spotify's regular controls. */
        #main:has(.Root__cinema-view :is(video,[data-testid="video-player-cinema"],.sTrz7X2Z1hk5tPw3o9bj)),
        #main .Root__top-container:has(.Root__cinema-view :is(video,[data-testid="video-player-cinema"],.sTrz7X2Z1hk5tPw3o9bj)),
        #main:has(.Root__cinema-view :is(video,[data-testid="video-player-cinema"],.sTrz7X2Z1hk5tPw3o9bj)) :is(.Root__now-playing-bar,.XvuTwlgQRqJ5NnVLN9ZH,[data-testid="now-playing-bar"],.main-nowPlayingBar-container,.main-nowPlayingBar-nowPlayingBar){
            background:#000!important;
            backdrop-filter:none!important;
            box-shadow:none!important
        }
        #main:has(.Root__cinema-view--controls-hidden :is(video,[data-testid="video-player-cinema"],.sTrz7X2Z1hk5tPw3o9bj)) :is(.Root__now-playing-bar,.XvuTwlgQRqJ5NnVLN9ZH,[data-testid="now-playing-bar"]){visibility:hidden}
        #cbp-lyrics.cover-only .cbp-lyric-art video{display:none!important}
        #cbp-lyrics .cbp-lyric-art{container-type:size}
        body.cbp-replace #main :is(.Root__right-sidebar,.s8fIIxwITjOk1aFOxhPv,[data-testid="right-sidebar"],#Desktop_PanelContainer_Id){display:none!important}
        body.cbp-replace #main{--right-sidebar-width:0px!important}
        body.cbp-replace #main :is(.Root__main-view,.R1kU6b2KxZc8FWfbYf3m){grid-area:main-view/main-view/main-view/right-sidebar!important}
        #cbp-lyrics [hidden]{display:none!important}
        #cbp-lyrics.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0;border-radius:0;z-index:99999;background:#121212;padding:4vh max(6vw,calc(50vw - 460px));font-size:clamp(24px,3vw,56px)}
        #cbp-lyrics.stage [data-lyrics-resize]{display:none}
        #cbp-lyrics.stage .cbp-lyric-art{position:absolute!important;inset:0!important;margin:0!important;mask-image:none!important;z-index:-1!important}
        #cbp-lyrics.stage .cbp-lyric-art :is(video,img){object-fit:cover!important}
        #cbp-lyrics .cbp-gap{font-size:15px;position:absolute;bottom:18px;left:50%;translate:-50%;z-index:2;white-space:nowrap;padding:7px 16px;border-radius:24px;color:white;background:#10121adb}
        @property --sung{syntax:'<percentage>';inherits:false;initial-value:0%}
        #cbp-lyrics.karaoke [aria-current] .cbp-original>span{background:linear-gradient(90deg,var(--sing-color,#ffdb8a) var(--sung),var(--panel-text) var(--sung));background-clip:text;-webkit-text-fill-color:transparent;transition:none}
        @media(prefers-reduced-motion:no-preference){
            #cbp-lyrics.karaoke [aria-current] .cbp-original>span{position:relative;bottom:var(--syllable-lift,0px)}
        }
        #cbp-lyrics .cbp-timing{font-size:11px;opacity:.8;margin:3px 0 6px}
        #cbp-lyrics .cbp-timing:empty{display:none}
        #cbp-lyrics.is-paused .cbp-lyric-art img{animation-play-state:paused!important}
        @media(prefers-reduced-motion:reduce){#cbp-lyrics .cbp-lyric-art img{animation:none!important}}
        #cbp-wall{position:fixed;inset:0;pointer-events:none;z-index:-1;width:100%;height:100%;object-fit:cover}
        body.cbp-theme #main,body.cbp-theme #main :is(.Root__main-view,.Root__nav-bar,.Root__now-playing-bar,[data-testid="now-playing-bar"],button,[role=slider]){--spice-button:var(--cbp-track)!important;--spice-button-active:var(--cbp-track)!important;--text-bright-accent:var(--cbp-track)!important;--essential-bright-accent:var(--cbp-track)!important;--background-press:var(--cbp-track)!important;--progress-bar-color:var(--cbp-track)!important;--text-base:var(--cbp-ink)!important}
        body.cbp-theme #main :is(h1,h2,h3,[data-testid=tracklist-row] a,button:hover,button[aria-pressed=true]){color:var(--cbp-ink)!important}
        body.cbp-theme #main :is([data-testid=control-button-playpause],.progress-bar__fg){background-color:var(--cbp-track)!important}
    `;
