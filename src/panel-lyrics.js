    Object.assign(DEFAULT_EXTRA, {
        lyricsOpen: false, lyricsWidth: 360, lyricsDim: 60, lyricsBlur: 0,
        lyricsTranslation: false, lyricsTranslationEngine: 'local', lyricsMediaPriority: 'canvas', lyricsLayout: 'overlay'
    });
    Object.assign(LIMITS, { lyricsWidth: [280, 640], lyricsDim: [0, 100], lyricsBlur: [0, 40] });
    const panelLines = payload => {
        if (typeof payload === 'string') payload = JSON.parse(payload);
        const lyrics = payload?.lyrics;
        return Array.isArray(lyrics?.lines) ? lyrics.lines.slice(0, 2500).flatMap(line => {
            const text = String(line?.words ?? '').slice(0, 10000);
            const start = Number(line?.startTimeMs);
            return text.trim() ? [{ text, end: Number(line.endTimeMs), beats: line.syllables || line.wordTimings, start: ['LINE_SYNCED','WORD_SYNCED','SYLLABLE_SYNCED'].includes(lyrics.syncType) && line.startTimeMs != null
                && Number.isFinite(start) && start >= 0 ? start : null }] : [];
        }) : [];
    };
    const lyricsBuildUI = APP.buildUI;
    const lyricsInit = APP.init;
    const lyricsRender = APP.render;
    Object.assign(APP, {
        lyricRequest: 0,
        buildUI() {
            lyricsBuildUI.call(this);
            const section = document.createElement('details');
            section.innerHTML = '<summary>Панель текста</summary>'
                + '<p class="cbp-hint">Alt+V открывает панель. Потяни за левый край, чтобы изменить ширину. Кнопка RU включает перевод.</p>'
                + '<h3>Перевод и чтение</h3>'
                + '<label class="cbp-row">Переводчик<select data-setting="lyricsTranslationEngine"><option value="local">Локальный · английский → русский</option><option value="mymemory">MyMemory · онлайн</option></select></label>'
                + '<p class="cbp-hint">MyMemory отправляет строки текущей и следующей песни сервису перевода. Локальная модель скачивается при первом использовании.</p>'
                + this.toggle('lyricsOnlyTranslation', 'Только перевод, когда он доступен')
                + this.toggle('lyricsRoman', 'Романизация корейского и японского')
                + '<p class="cbp-hint">Для чтения кандзи при первом запуске скачивается словарь Kuromoji (~18 МБ). Текст обрабатывается на устройстве.</p>'
                + '<h3>Изображение</h3>'
                + '<label class="cbp-row">Изображение<select data-setting="lyricsMediaPriority"><option value="canvas">Canvas или обложка</option><option value="cover">Только обложка</option></select></label>'
                + '<label class="cbp-row">Расположение текста<select data-setting="lyricsLayout"><option value="below">Сверху над изображением</option><option value="above">Снизу под изображением</option><option value="overlay">Поверх изображения</option></select></label>'
                + this.toggle('lyricsMotion', 'Анимировать обложку без Canvas')
                + this.slider('Затемнение панели', 'lyricsDim', 0, 100, 1, '%')
                + this.slider('Размытие панели', 'lyricsBlur', 0, 40, 1, 'px')
                + '<h3>Оформление</h3>'
                + this.toggle('lyricsPanelStyle', 'Подсветка краёв, градиент и матовое стекло')
                + '<h3>Поведение</h3>'
                + this.toggle('replaceSidebar', 'Заменять правую панель Spotify')
                + this.toggle('karaoke', 'Караоке по слогам и словам')
                + this.toggle('approximateBeats', 'Приблизительное караоке без точных меток')
                + '<p class="cbp-hint">Караоке использует метки Spicy Lyrics или Spotify. Если меток нет, можно включить расчёт времени по словам.</p>';
            const extra = document.createElement('details');
            extra.innerHTML = '<summary>Дополнительно</summary>'
                + this.toggle('warmNext', 'Загружать Canvas следующего трека заранее')
                + this.slider('Кэш переводов', 'translationMB', 1, 500, 1, ' МБ')
                + '<p class="cbp-hint">Переводы хранятся до 30 дней.</p>';
            this.clipLog = document.createElement('details');
            this.clipLog.innerHTML = '<summary>Журнал переключений</summary>'
                + '<p class="cbp-hint">Последние 100 событий с запуска Lite. Время в миллисекундах, номер переключения и режим плеера. Новые события сверху.</p>'
                + '<pre style="max-height:240px;overflow:auto;white-space:pre-wrap;font-size:12px"></pre>';
            this.clipLog.ontoggle = () => { if (this.clipLog.open) this.renderClipLog(); };
            extra.append(this.clipLog);
            this.menu.querySelector('footer').before(section, extra);
            this.cacheSettingControls();
            this.syncUI();
        },
        async init() {
            this.lyricsPanel = document.createElement('aside');
            this.lyricsPanel.id = 'cbp-lyrics';
            this.lyricsPanel.hidden = true;
            this.lyricsPanel.setAttribute('aria-label', 'Текст песни');
            this.lyricsPanel.innerHTML = '<div class="cbp-lyric-art" aria-hidden="true"></div>'
                + '<div data-lyrics-resize tabindex="0" role="separator" aria-orientation="vertical" aria-label="Ширина панели текста" title="Потяни, чтобы изменить ширину"></div>'
                + '<header><strong>Текст песни</strong><button data-translation title="Русский перевод" aria-label="Русский перевод" aria-pressed="false">RU</button>'
                + '<button data-retry aria-label="Обновить текст">↻</button><button data-close aria-label="Закрыть текст песни">✕</button></header>'
                + '<p class="cbp-reading-status" role="status"></p><p class="cbp-lyric-status" role="status"></p><p class="cbp-translation-status" role="status" hidden></p>'
                + '<div class="cbp-lines" tabindex="0" aria-label="Строки песни"></div>';
            this.lyricsPanel.querySelector('[data-close]').onclick = () => this.toggleLyricsPanel();
            this.lyricsPanel.querySelector('[data-retry]').onclick = () => this.refreshLyrics(true);
            this.lyricsPanel.querySelector('[data-translation]').onclick = () => {
                this.settings.lyricsTranslation = !this.settings.lyricsTranslation;
                this.save();
                this.applyReadingOptions();
                this.updatePanelTranslation();
            };
            const list = this.lyricsPanel.querySelector('.cbp-lines');
            this.bindLyricsResize();
            document.addEventListener('visibilitychange', () => this.onPanelVisibility());
            list.addEventListener('wheel', () => { this.lyricBrowseUntil = Date.now() + 4000; }, { passive: true });
            list.addEventListener('touchmove', () => { this.lyricBrowseUntil = Date.now() + 4000; }, { passive: true });
            const style = document.createElement('style');
            style.textContent = LYRIC_CSS;
            document.head.append(style);
            this.initStage();
            document.body.append(this.lyricsPanel);
            await lyricsInit.call(this);
        },
        bindLyricsResize() {
            const panel = this.lyricsPanel;
            const handle = panel.querySelector('[data-lyrics-resize]');
            const [min, max] = LIMITS.lyricsWidth;
            handle.setAttribute('aria-valuemin', min);
            handle.setAttribute('aria-valuemax', max);
            let drag;
            const setWidth = width => {
                if (width === this.settings.lyricsWidth) return;
                this.settings.lyricsWidth = width;
                this.save();
            };
            const preview = width => {
                document.body.style.setProperty('--cbp-lyrics-width', width + 'px');
                handle.setAttribute('aria-valuenow', width);
                this.schedulePanelAnchor();
            };
            const fit = width => clamp(Math.round(width), min, Math.max(min, Math.min(max, innerWidth - 16)));
            handle.addEventListener('pointerdown', event => {
                if (event.button !== 0 || drag) return;
                event.preventDefault();
                handle.focus();
                drag = { id: event.pointerId, x: event.clientX, start: panel.getBoundingClientRect().width, width: null };
                handle.setPointerCapture(event.pointerId);
                handle.dataset.resizing = '';
            });
            handle.addEventListener('pointermove', event => {
                if (drag?.id !== event.pointerId || event.clientX === drag.x && drag.width === null) return;
                drag.width = fit(drag.start + drag.x - event.clientX);
                preview(drag.width);
            });
            handle.addEventListener('pointerup', event => {
                if (drag?.id === event.pointerId && drag.width !== null) setWidth(drag.width);
            });
            handle.addEventListener('lostpointercapture', () => {
                drag = null;
                delete handle.dataset.resizing;
                preview(this.settings.lyricsWidth);
            });
            handle.addEventListener('keydown', event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                event.stopPropagation();
                const width = fit(panel.getBoundingClientRect().width + (event.key === 'ArrowLeft' ? 16 : -16));
                setWidth(width);
                preview(width);
            });
        },
        async render() {
            await lyricsRender.call(this);
            if (!this.lyricsPanel) return;
            const { lyricsOpen, lyricsWidth, lyricsLayout } = this.settings;
            const wasOpen = !this.lyricsPanel.hidden;
            document.body.classList.toggle('cbp-panel-lyrics', lyricsOpen);
            this.lyricsPanel.hidden = !lyricsOpen;
            this.lyricsPanel.style.setProperty('--panel-dim', this.settings.lyricsDim / 100);
            this.lyricsPanel.style.setProperty('--panel-blur', this.settings.lyricsBlur + 'px');
            this.applyLyricsPalette();
            this.lyricsPanel.dataset.layout = lyricsLayout;
            if (!this.lyricsPanel.querySelector('[data-lyrics-resize][data-resizing]')) {
                document.body.style.setProperty('--cbp-lyrics-width', lyricsWidth + 'px');
                this.lyricsPanel.querySelector('[data-lyrics-resize]').setAttribute('aria-valuenow', lyricsWidth);
            }
            if (lyricsOpen && !wasOpen) this.resumeLyrics();
            this.applyReadingOptions();
            this.renderStage();
            this.showTimingSource();
            if (!lyricsOpen && wasOpen) {
                clearInterval(this.lyricsTimer);
                this.dropNextLyrics();
                this.panelLyricAbort?.abort();
                if (!this.usesGlobalArt()) this.clearLyricsArtwork();
                this.cancelPanelTranslation();
                this.closeLocalTranslator();
                this.panelLyricKey = null;
                if (!this.usesGlobalArt()) this.panelArtworkKey = null;
                this.panelLyricLines = [];
                this.lyricRows = [];
                this.translationIdleLines = null;
                this.lyricsPanel.querySelector('.cbp-lines').replaceChildren();
                cancelAnimationFrame(this.beatFrame);
                this.beatFrame = 0;
            }
            if (lyricsOpen) {
                this.refreshLyrics();
                this.updatePanelTranslation();
                this.schedulePanelAnchor();
            }
        },
        toggleLyricsPanel() {
            this.settings.lyricsOpen = !this.settings.lyricsOpen;
            this.save();
            this.render();
        },
        async currentLyricsData(uri,signal) {
            // The desktop player can restore its queue before Cosmos is ready.
            for (const delay of [0,1500,4000,8000]) {
                if (delay) await racePanelRequest(new Promise(resolve=>setTimeout(resolve,delay)),signal);
                signal.throwIfAborted();
                try { return await this.loadLyricsData(uri,signal); }
                catch (error) {
                    if (signal.aborted || delay===8000 || error?.status===404) throw error;
                }
            }
        },
        async loadLyricsData(uri, signal) {
            const url = 'https://spclient.wg.spotify.com/color-lyrics/v2/track/' + uri.split(':')[2]
                + '?format=json&vocalRemoval=false&market=from_token';
            const deadline = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
            const platform = Spicetify.Platform;
            const token = platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;
            let payload;
            if (token) {
                const response = await fetch(url, {
                    signal: deadline, credentials: 'omit', redirect: 'error',
                    headers: { Authorization: 'Bearer ' + token, 'Spotify-App-Version': platform.version,
                        'App-Platform': platform.PlatformData?.app_platform || 'Desktop' }
                });
                if (!response.ok) throw Object.assign(Error('Lyrics unavailable'), {status:response.status});
                payload = await response.json();
            } else {
                // Older clients expose only Cosmos. Ignore responses after cancellation.
                payload = await racePanelRequest(Spicetify.CosmosAsync.get(url), deadline);
            }
            const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
            const lines = panelLines(data);
            return { lines, language: this.lyricLanguage(data?.lyrics?.language, lines) };
        },
        dropNextLyrics() {
            this.nextLyrics?.controller.abort();
            this.nextLyrics?.artController?.abort();
            this.nextLyrics = null;
            this.queueCheckAt = 0;
        },
        async prepareNextLyrics() {
            const now = Date.now();
            if (this.trackTimer || document.hidden || !this.settings.lyricsOpen || !this.panelLyricKey || this.checkingQueue
                || now < this.queueCheckAt) return;
            this.queueCheckAt = now + 1500;
            if (this.hasNativeClip()) return;
            this.checkingQueue = true;
            const current = this.panelLyricAbort.signal;
            try {
                const queue = await Spicetify.Platform?.PlayerAPI?.getQueue?.();
                if (current.aborted || document.hidden || this.hasNativeClip()) return;
                const entry = queue?.queued?.[0] ?? queue?.nextUp?.[0] ?? Spicetify.Queue?.nextTracks?.[0];
                const uri = (entry?.contextTrack ?? entry)?.uri;
                if (this.nextLyrics && uri !== this.nextLyrics.uri) this.dropNextLyrics();
                if (!/^spotify:track:[a-zA-Z0-9]+$/.test(uri) || uri === this.panelLyricKey) return;
                if (!this.nextLyrics) {
                    const next = this.nextLyrics = { uri, controller: new AbortController() };
                    this.warmCanvas(next, entry?.contextTrack ?? entry);
                    next.loading = this.loadLyricsData(uri, next.controller.signal).catch(() => null);
                    next.data = await next.loading;
                }
                const next = this.nextLyrics;
                if (current.aborted || !next?.data || !this.panelTranslationDone || !this.settings.lyricsTranslation) return;
                const engine = this.settings.lyricsTranslationEngine;
                if (next.engine === engine) return;
                next.engine = engine;
                this.prepareTranslation(next, engine).catch(() => {});
            } catch {
                // A failed preview never replaces the normal request on track change.
            } finally { this.checkingQueue = false; }
        },
        panelItem() {
            const player = Spicetify.Player;
            const api = Spicetify.Platform?.PlayerAPI;
            const item = player?.data?.item ?? player?.origin?._state?.item ?? api?._state?.item;
            if (item?.uri) return item;
            try {
                const current = Spicetify.Queue?.current ?? api?.getQueue?.()?.current;
                return current?.contextTrack ?? current;
            } catch { return null; }
        },
        async refreshLyrics(force = false, upgrade = null) {
            if (this.trackTimer || this.lyricsPanel.hidden || document.hidden) return;
            const item = this.panelItem();
            const uri = item?.uri ?? '';
            this.refreshLyricsArtwork(item, force);
            if (!force && !upgrade && uri === this.panelLyricKey) return;
            const prepared = !force && this.nextLyrics?.uri === uri ? this.nextLyrics : null;
            if (prepared && !prepared.data) {
                prepared.artController?.abort();
                this.nextLyrics = null;
            }
            if (!upgrade) this.dropNextLyrics();
            this.timingLabel.textContent = "";
            this.lyricsPanel.querySelector('.cbp-reading-status').textContent = '';
            if (uri !== this.panelLyricKey) this.panelLyricLanguage = null;
            this.panelLyricKey = uri;
            this.panelLyricAbort?.abort();
            this.cancelPanelTranslation();
            this.panelLyricAbort = new AbortController();
            const { signal } = this.panelLyricAbort;
            const request = ++this.lyricRequest;
            const list = this.lyricsPanel.querySelector('.cbp-lines');
            const status = this.lyricsPanel.querySelector('.cbp-lyric-status');
            list.replaceChildren();
            list.scrollTop = 0;
            this.panelLyricLines = [];
            this.lyricRows = [];
            this.gapLabel.hidden = true;
            this.panelLyricIndex = -1;
            this.lyricBrowseUntil = 0;
            if (!/^spotify:track:[a-zA-Z0-9]+$/.test(uri)) {
                status.textContent = uri ? 'Текст недоступен для этого типа записи (' + uri.split(':')[1] + ')' : 'Включи песню, чтобы увидеть текст';
                return;
            }
            status.textContent = 'Загружаю текст Spotify…';
            try {
                if (prepared && !prepared.data) {
                    signal.addEventListener('abort', () => prepared.controller.abort(), { once: true });
                }
                const spicy = upgrade || await this.spicyLyrics(uri,signal);
                if (signal.aborted) return;
                if (!spicy) this.watchSpicyLyrics(uri,signal);
                const cached = spicy || (prepared && await prepared.loading);
                if (signal.aborted) return;
                const data = cached || await this.currentLyricsData(uri, signal);
                if (signal.aborted || request !== this.lyricRequest || uri !== this.panelItem()?.uri) return;
                const { lines, language } = data;
                this.panelLyricLines = lines;
                this.panelLyricLanguage = language;
                const precise = lines.some(line=>line.start!==null && timedParts(line,false).length>0);
                this.timingLabel.dataset.source = data.source || 'Spotify';
                this.timingLabel.dataset.timing = precise ? 'слоги и слова' : lines.some(l=>l.start!==null) ? 'по строкам' : 'без синхронизации';
                this.showTimingSource();
                status.textContent = lines.length ? '' : 'Для этой песни текст не найден';
                this.lyricRows = lines.map(line => {
                    const row = document.createElement(line.start === null ? 'div' : 'button');
                    row.className = 'cbp-line';
                    row.dir = 'auto';
                    const original = document.createElement('span');
                    original.className = 'cbp-original';
                    original.textContent = line.text;
                    const translated = document.createElement('span');
                    translated.className = 'cbp-translation';
                    translated.lang = 'ru';
                    translated.hidden = true;
                    const reading = document.createElement('span');
                    reading.className = 'cbp-reading';
                    reading.dir = 'ltr';
                    row.append(original, reading, translated);
                    if (line.start !== null) row.onclick = () => {
                        const target = Math.max(0, line.start);
                        Spicetify.Player?.seek?.(target);
                        this.lyricBrowseUntil = 0;
                        this.syncPanelLyrics(target, true);
                    };
                    return row;
                });
                list.append(...this.lyricRows);
                this.updateReading();
                this.syncPanelLyrics();
                this.updatePanelTranslation();
            } catch {
                if (!signal.aborted && request === this.lyricRequest) status.textContent = 'Текст недоступен. Нажми ↻, чтобы повторить.';
            }
        },
        showTimingSource() {
            if (!this.panelLyricLines?.length) return;
            const {source,timing}=this.timingLabel.dataset;
            const mode = this.settings.karaoke && this.settings.approximateBeats && timing==='по строкам'
                ? 'приблизительное караоке' : timing;
            this.timingLabel.textContent=source+' · '+mode;
        },
        syncPanelLyrics(progress = Spicetify.Player?.getProgress?.(), reanchor = false) {
            if (!Number.isFinite(progress) || this.lyricsPanel.hidden || document.hidden) return;
            let index = -1, start = -1;
            this.panelLyricLines?.forEach((line, i) => {
                if (line.start !== null && line.start <= progress && line.start >= start) {
                    index = i;
                    start = line.start;
                }
            });
            const previous = this.panelLyricIndex;
            if (index !== previous) {
                this.lyricRows?.[previous]?.removeAttribute('aria-current');
                this.lyricRows?.[index]?.setAttribute('aria-current', 'true');
                this.panelLyricIndex = index;
            }
            this.updateKaraoke(progress, index, previous);
            if (Date.now() < this.lyricBrowseUntil) return;
            const resume = this.lyricBrowseUntil > 0;
            this.lyricBrowseUntil = 0;
            const row = this.lyricRows?.[index];
            if (row && (index !== previous || reanchor || resume)) {
                const list = row.parentElement;
                const target = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
                list.scrollTo({ top: target, behavior: previous < 0 || reanchor || this.reduced?.matches ? 'instant' : 'smooth' });
            }
        },
        schedulePanelAnchor() {
            if (this.lyricAnchor) return;
            this.lyricAnchor = requestAnimationFrame(() => {
                this.lyricAnchor = 0;
                this.syncPanelLyrics(undefined, true);
            });
        }
    });
    function racePanelRequest(request, signal) {
        return new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason);
            Promise.resolve(request).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
            if (signal.aborted) abort();
            else signal.addEventListener('abort', abort, { once: true });
        });
    }
    const LYRIC_CSS = `
        body.cbp-panel-lyrics{--panel-space:min(var(--cbp-lyrics-width,360px),45vw)}
        body.cbp-panel-lyrics #main{width:calc(100% - var(--panel-space) - 8px)!important;min-width:0!important}
        #cbp-lyrics[hidden]{display:none}
        #cbp-lyrics{position:fixed;inset:0 8px 0 auto;z-index:90;box-sizing:border-box;width:var(--panel-space);display:flex;flex-direction:column;isolation:isolate;overflow:hidden;padding:36px 18px 18px;border:1px solid #ffffff26;border-radius:12px;background:#171b24;color:var(--panel-text,#fff);font:24px/1.4 system-ui;box-shadow:0 12px 32px #0007}
        #cbp-lyrics .cbp-lyric-art{position:absolute;inset:0;z-index:-1;overflow:hidden}
        #cbp-lyrics .cbp-lyric-art::after{content:'';position:absolute;inset:0;background:rgb(0 0 0 / var(--panel-dim))}
        #cbp-lyrics:not(.cover-only) .cbp-lyric-art[data-source=canvas] > img{display:none}
        #cbp-lyrics .cbp-lyric-art :is(img,video){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
        #cbp-lyrics .cbp-lyric-art :is(img,video){filter:blur(var(--panel-blur));scale:1.04}
        #cbp-lyrics:is([data-layout=above],[data-layout=below]) .cbp-lyric-art{position:relative;inset:auto;order:1;z-index:auto;flex:0 0 min(28vh,245px);margin-block:8px;border-radius:8px;background:#11151e}
        #cbp-lyrics:is([data-layout=above],[data-layout=below]) .cbp-lyric-art:empty{display:none}
        #cbp-lyrics:is([data-layout=above],[data-layout=below]) .cbp-lyric-art :is(img,video){object-fit:contain;scale:none}
        #cbp-lyrics[data-layout=above] .cbp-lines{order:2}
        #cbp-lyrics header{display:flex;align-items:center;gap:8px;font-size:15px}
        #cbp-lyrics header strong{margin-inline-end:auto}
        #cbp-lyrics header button{background:#ffffff17;color:inherit;border:1px solid #ffffff33;border-radius:6px;padding:5px 8px;cursor:pointer}
        #cbp-lyrics [data-lyrics-resize]{position:absolute;inset:0 auto 0 0;width:10px;z-index:3;cursor:ew-resize;touch-action:none}
        #cbp-lyrics [data-lyrics-resize]::after{content:'';position:absolute;inset:calc(50% - 21px) auto auto 3px;width:3px;height:42px;border-radius:4px;background:#ffffff55}
        #cbp-lyrics [data-lyrics-resize]:is(:hover,:focus-visible,[data-resizing])::after{background:#dce7ff}
        #cbp-lyrics button[aria-pressed=true]{background:#ffffff38}
        #cbp-lyrics p{font-size:13px;margin:6px 0}
        #cbp-lyrics p:empty,#cbp-lyrics .cbp-translation[hidden],#cbp-lyrics video[hidden]{display:none}
        #cbp-lyrics .cbp-lines{position:relative;overflow:auto;overscroll-behavior:contain;min-height:0;flex:1;padding-block:12px;scrollbar-width:thin}
        #cbp-lyrics .cbp-line{display:block;width:100%;padding:9px 5px;color:inherit;background:transparent;border:0;text-align:start;font:inherit;overflow-wrap:anywhere;border-radius:5px;transition:transform 240ms ease-out,background-color 240ms ease-out}
        #cbp-lyrics button.cbp-line{cursor:pointer}
        #cbp-lyrics .cbp-line[aria-current=true]{font-weight:700;color:var(--panel-highlight,#fff);background:var(--panel-row,#ffffff1a);transform:translateY(-.16em)}
        #cbp-lyrics .cbp-translation{display:block;font-size:.7em;color:inherit;margin-top:.2em}
    
        #cbp-lyrics .cbp-reading{display:none;font-size:.78em;opacity:.86;margin-top:.18em}
        #cbp-lyrics.has-reading .cbp-reading:not(:empty){display:block}
        #cbp-lyrics.only-translation .cbp-line:has(.cbp-translation:not([hidden]):not(:empty)) :is(.cbp-original,.cbp-reading){display:none}
        #cbp-lyrics.only-translation .cbp-translation{font-size:inherit;margin:0}
        #cbp-lyrics.has-style{border-color:color-mix(in srgb,var(--panel-glow) 58%,transparent);box-shadow:inset 0 0 26px color-mix(in srgb,var(--panel-glow) 19%,transparent),0 0 16px color-mix(in srgb,var(--panel-glow) 33%,transparent);transition:box-shadow 1.4s,border-color 1.4s}
        #cbp-lyrics.has-style::after{content:'';position:absolute;inset:0;pointer-events:none;border-radius:inherit;box-shadow:inset 0 0 18px color-mix(in srgb,var(--panel-glow) 20%,transparent);transition:box-shadow 1.4s}
        #cbp-lyrics.has-style{background:linear-gradient(140deg,#ffffff12,transparent 58%),#121822bc;backdrop-filter:blur(22px) saturate(130%)}
        #cbp-lyrics.has-style .cbp-lines{background:#ffffff0a;border:1px solid #ffffff1f;border-radius:12px;padding-inline:8px;backdrop-filter:blur(9px) saturate(120%)}
        #cbp-lyrics.has-style[data-layout=above] .cbp-lyric-art{mask-image:linear-gradient(black 63%,transparent)}
        #cbp-lyrics.has-style[data-layout=below] .cbp-lyric-art{mask-image:linear-gradient(transparent,black 37%)}
        #cbp-lyrics.has-style[data-layout=overlay] .cbp-lyric-art::after{background:linear-gradient(180deg,rgb(0 0 0 / calc(var(--panel-dim)*.72)),rgb(0 0 0 / var(--panel-dim)) 65%)}
        @keyframes cbp-cover-pan{from{transform:scale(1.015) translate(-.5%,0)}to{transform:scale(1.105) translate(1.4%,-1%)}}
        #cbp-lyrics.has-motion .cbp-lyric-art[data-source=cover] img{animation:cbp-cover-pan 14s ease-in-out infinite alternate}
        #cbp-lyrics.is-paused.has-motion .cbp-lyric-art[data-source=cover] img{animation-play-state:paused}
        @media(prefers-reduced-motion:reduce){
            #cbp-lyrics.has-motion .cbp-lyric-art[data-source=cover] img{animation:none}
            #cbp-lyrics .cbp-line[aria-current=true]{transform:none}
            #cbp-lyrics .cbp-line,#cbp-lyrics.has-style,#cbp-lyrics.has-style::after{transition:none}
        }
    `;
