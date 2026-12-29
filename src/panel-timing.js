    // Spicy Lyrics stores the processed payload under /<Spotify track ID>.
    // Read only the current track. Never modify the other extension's cache.
    function spicyTiming(record, uri) {
        const data = record?.Content;
        if (!(record?.ExpiresAt > Date.now()) || data?.Type !== 'Syllable'
            || (data.uri && data.uri !== uri) || !Array.isArray(data.Content)) return null;
        const lines = [];
        for (const group of data.Content.slice(0,2500)) {
            const lead = group?.Lead;
            if (!Array.isArray(lead?.Syllables) || !lead.Syllables.length) continue;
            const beats = [];
            let text = '', space = false;
            for (const part of lead.Syllables) {
                if (typeof part?.Text !== 'string' || !part.Text.trim()) continue;
                if (space && !/\s$/.test(text) && !/^\s/.test(part.Text)) text += ' ';
                const startTimeMs = Math.round(part.StartTime * 1000);
                const endTimeMs = Math.round(part.EndTime * 1000);
                if (part.StartTime == null || !Number.isFinite(startTimeMs) || startTimeMs < 0 ||
                    !Number.isFinite(endTimeMs) || endTimeMs < startTimeMs ||
                    startTimeMs < (beats.at(-1)?.startTimeMs ?? 0)) return null;
                text += part.Text;
                beats.push({text:part.Text, startTimeMs,endTimeMs});
                space = !part.IsPartOfWord;
            }
            if (!text.trim() || text.length>10000) continue;
            const start = beats[0].startTimeMs, end = beats.at(-1).endTimeMs;
            if (end <= start) return null;
            lines.push({text,start,end,beats});
        }
        if (!lines.some(line=>line.beats.length>1)) return null;
        return {lines:lines.sort((a,b)=>a.start-b.start),source:'Spicy Lyrics',language:data.Language || data.language};
    }

    // Do not infer word boundaries when the supplied text and timings disagree.
    function timedParts(line, approximate, end) {
        const marks = line.beats, text = line.text;
        if (Array.isArray(marks) && marks.length) {
            let parts;
            if (marks.every(m=>Number.isInteger(m?.numChars) && m.numChars>0)
                && marks.reduce((n,m)=>n+m.numChars,0)===text.length) {
                let pos=0;
                parts=marks.map(m=>text.slice(pos,pos+=m.numChars));
            } else {
                const labels=marks.map(m=>String(m?.text??m?.word??'').trim());
                if (labels.every(Boolean) && labels.join('').replace(/\s/g,'')===text.replace(/\s/g,'')) {
                    let pos=0;
                    parts=labels.map((label,i)=>{
                        const begin=pos;
                        for (const char of label.replace(/\s/g,'')) {
                            while (pos<text.length && /\s/.test(text[pos])) pos++;
                            pos+=char.length;
                        }
                        return text.slice(begin,i===labels.length-1 ? text.length : pos);
                    });
                } else if (labels.every(label=>!label)) {
                    parts=text.match(/\s*\S+\s*/gu);
                }
            }
            if (parts?.length===marks.length && parts.join('')===text) {
                const result=parts.map((word,i)=>({
                    word, begin:Number(marks[i]?.startTimeMs ?? NaN),
                    finish:Number(marks[i]?.endTimeMs || marks[i+1]?.startTimeMs || line.end)
                }));
                if (result.every((m,i)=>Number.isFinite(m.begin) && Number.isFinite(m.finish)
                    && m.begin >= (result[i-1]?.begin ?? line.start) && m.finish>=m.begin)
                    && result.some(m=>m.finish>m.begin)) return result;
            }
        }
        if (!approximate) return [];
        let offset=0;
        return (text.match(/\s*\S+\s*/gu)||[]).map(word=>({
            word,begin:line.start+(end-line.start)*offset/text.length,
            finish:line.start+(end-line.start)*(offset+=word.length)/text.length
        }));
    }

    const beatTimelines = new WeakMap();

    function paintSyllable(el, ms) {
        const fill = clamp((ms - el.begin) / Math.max(1, el.finish - el.begin), 0, 1) * 100;
        if (fill === el.fill) return;
        el.fill = fill;
        el.style.setProperty('--sung', fill + '%');
        el.style.setProperty('--syllable-lift', (fill * .0011) + 'em');
    }

    Object.assign(APP,{
        async spicyLyrics(uri, signal) {
            if (!window.caches || signal.aborted) return null;
            try {
                const path='/'+uri.split(':')[2];
                const response=await caches.match(path,{cacheName:'SpicyLyrics_LyricsStore_g1'});
                if (!response || signal.aborted) return null;
                const data=spicyTiming(await response.json(),uri);
                if (!data || signal.aborted) return null;
                data.language=this.lyricLanguage(typeof data.language==='string' ? data.language : this.panelLyricLanguage,data.lines);
                return data;
            } catch { return null; }
        },
        watchSpicyLyrics(uri,signal) {
            if (!window.caches) return;
            let delay=750;
            const check=async()=>{
                if (signal.aborted || this.panelLyricKey!==uri) return;
                if (!document.hidden) {
                    const data=await this.spicyLyrics(uri,signal);
                    if (signal.aborted || this.panelItem()?.uri!==uri) return;
                    if (data) {
                        this.refreshLyrics(false,data);
                        return;
                    }
                    delay=Math.min(15000,delay*2);
                }
                timer=setTimeout(check,delay);
            };
            let timer=setTimeout(check,delay);
            signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
        },
        paintBeats(original,ms) {
            const first = original.firstElementChild;
            if (!first) return;
            const count = original.childElementCount;
            let timeline = beatTimelines.get(first);
            if (!timeline || timeline.parts.length !== count) {
                const parts = Array.from(original.children);
                const ends = parts.map(el => Math.max(el.begin + 1, el.finish));
                const disjoint = parts.every((el, i) => !i || ends[i - 1] <= el.begin);
                timeline = { parts, ends, disjoint, position: 0 };
                beatTimelines.set(first, timeline);
                for (const el of parts) paintSyllable(el, ms);
            }
            if (!timeline.disjoint) {
                for (const el of timeline.parts) paintSyllable(el, ms);
                return;
            }
            let lo = 0, hi = count;
            while (lo < hi) {
                const middle = (lo + hi) >>> 1;
                if (timeline.ends[middle] <= ms) lo = middle + 1;
                else hi = middle;
            }
            // Only the current syllable and those crossed since the previous frame can change.
            const last = Math.min(count - 1, Math.max(lo, timeline.position));
            for (let i = Math.min(lo, timeline.position); i <= last; i++) paintSyllable(timeline.parts[i], ms);
            timeline.position = lo;
        },
        animateBeats(original) {
            if (this.beatFrame || this.panelPaused() || !original.childElementCount) return;
            let lastPaint = -Infinity;
            const tick=now=>{
                this.beatFrame=0;
                if (this.lyricsPanel.hidden || this.panelPaused() || !original.isConnected ||
                    !original.parentElement.hasAttribute('aria-current') || !original.childElementCount) return;
                if (now - lastPaint < 1000 / 60 - 1) {
                    this.beatFrame = requestAnimationFrame(tick);
                    return;
                }
                lastPaint = now;
                const ms=Spicetify.Player?.getProgress?.();
                if (!Number.isFinite(ms)) return;
                this.paintBeats(original,ms);
                if (ms<original.lastElementChild.finish) this.beatFrame=requestAnimationFrame(tick);
            };
            this.beatFrame=requestAnimationFrame(tick);
        }
    });
