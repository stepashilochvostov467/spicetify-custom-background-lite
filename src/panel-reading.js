    Object.assign(DEFAULT_EXTRA, {
        lyricsRoman: true, lyricsOnlyTranslation: false, lyricsPanelStyle: true, lyricsMotion: true
    });

    Object.assign(APP, {
        applyReadingOptions() {
            const panel = this.lyricsPanel, s = this.settings;
            panel.classList.toggle('has-style', s.lyricsPanelStyle);
            panel.classList.toggle('has-motion', s.lyricsMotion);
            panel.classList.toggle('only-translation', s.lyricsOnlyTranslation && s.lyricsTranslation);
            this.updateReading();
            this.syncReadingMotion();
        },
        panelPaused() {
            if (document.hidden) return true;
            try { return Spicetify.Player?.isPlaying?.() === false; }
            catch { return true; }
        },
        syncReadingMotion() {
            const paused = this.panelPaused();
            this.lyricsPanel.classList.toggle('is-paused', paused);
            this.syncLyricsCanvas?.();
        },
        resumeLyrics() {
            clearInterval(this.lyricsTimer);
            if (document.hidden || this.lyricsPanel.hidden) return;
            this.lyricsTimer = setInterval(() => {
                this.syncReadingMotion();
                this.refreshLyrics();
                this.prepareNextLyrics();
                this.syncPanelLyrics();
            }, 250);
        },
        onPanelVisibility() {
            if (this.lyricsPanel.hidden) return;
            this.syncReadingMotion();
            this.resumeLyrics();
            if (document.hidden) {
                this.dropNextLyrics();
                this.cancelPanelTranslation();
                this.stopReading();
                this.closeLocalTranslator();
            } else {
                this.refreshLyrics();
                this.updatePanelTranslation();
                this.updateReading();
                this.syncPanelLyrics(undefined, true);
            }
        },
        stopReading() {
            this.readingWorker?.terminate();
            this.readingWorker = null;
            this.readingLines = null;
            this.lyricsPanel.querySelector('.cbp-reading-status').textContent = '';
        },
        updateReading() {
            const lines = this.panelLyricLines;
            const status = this.lyricsPanel.querySelector('.cbp-reading-status');
            if (!this.settings.lyricsRoman || this.lyricsPanel.hidden || document.hidden) {
                this.stopReading();
                this.lyricsPanel.classList.remove('has-reading');
                return;
            }
            if (!lines?.length || this.readingLines === lines) return;
            this.readingLines = lines;
            if (!lines.some(({text}) => /[가-힣]|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(text)
                || (/^ja|^jpn/.test(this.panelLyricLanguage) && /\p{Script=Han}/u.test(text)))) {
                this.readingWorker?.terminate();
                this.readingWorker = null;
                return;
            }
            const fail = () => {
                this.stopReading();
                status.textContent = 'Романизация недоступна. Нажми ↻ для повтора.';
            };
            try {
                if (!this.readingWorker) {
                    const url = URL.createObjectURL(new Blob([romanWorkerSource], {type:'text/javascript'}));
                    try { this.readingWorker = new Worker(url); }
                    finally { URL.revokeObjectURL(url); }
                    this.readingWorker.onerror = fail;
                    this.readingWorker.onmessage = ({ data }) => {
                        if (data.id !== this.lyricRequest || this.readingLines !== this.panelLyricLines) return;
                        status.textContent = data.partial ? 'Японский словарь недоступен. Кандзи оставлены в оригинале.' : '';
                        data.results.forEach((value, i) => {
                            this.lyricRows[i].querySelector('.cbp-reading').textContent = value;
                        });
                        this.lyricsPanel.classList.add('has-reading');
                        this.schedulePanelAnchor();
                    };
                }
                status.textContent = 'Готовлю романизацию…';
                this.readingWorker.postMessage({ id:this.lyricRequest, lines:lines.map(row => row.text), language:this.panelLyricLanguage });
            } catch { fail(); }
        }
    });
