    const STUDIO_DEFAULTS = {
        hidePodcasts:false, hideRecommendations:false, hideSidebar:false, hideStore:false,
        coverRadius:8, coverScale:100, rowHeight:56, fontSize:14
    };
    Object.assign(DEFAULT_EXTRA, STUDIO_DEFAULTS);
    Object.assign(LIMITS,{coverRadius:[0,40],coverScale:[70,130],rowHeight:[40,88],fontSize:[12,20]});
    const originalBuildUI=APP.buildUI, originalRender=APP.render, originalInit=APP.init;
    Object.assign(APP, {
        scanHomeShelves() {
            if(!this.settings)return;
            this.scanHomeFilters();
            if(!this.settings.hidePodcasts&&!this.settings.hideRecommendations){for(const el of document.querySelectorAll('[data-cbp-hide-section]'))el.removeAttribute('data-cbp-hide-section');return;}
            for(const el of document.querySelectorAll('[data-testid="home-page"] :is(section,.Shelf)')) {
                if(el.querySelector('section,.Shelf'))continue;
                const title=el.querySelector('h2,h3')?.textContent||'';
                const podcast=!!el.querySelector('a[href^="/show/"],a[href^="/episode/"],a[href^="/audiobook/"],a[href^="/book/"],a[href^="/chapter/"]');
                const recommended=/рекоменд|специально для тебя|тебе может понравиться|сделано для тебя|recommended|made for you|suggested for you|you might like/i.test(title);
                el.toggleAttribute('data-cbp-hide-section',(this.settings.hidePodcasts&&podcast)||(this.settings.hideRecommendations&&recommended));
            }
        },
        scanHomeFilters() {
            const root=document.querySelector('.Root__main-view,.R1kU6b2KxZc8FWfbYf3m')||document.querySelector('[data-testid="home-page"]');
            if(!root)return;
            const hidden=this.hiddenHomeChips||=new Set(),next=new Set();
            if(!this.settings.hidePodcasts){for(const el of hidden)el.removeAttribute('data-cbp-hide-chip');hidden.clear();return;}
            const label=el=>(el.getAttribute('aria-label')||el.textContent||'').trim().toLocaleLowerCase();
            const controls=[...root.querySelectorAll('button,[role="tab"],[role="checkbox"],a[href]')];
            for(const button of controls){
                if(!/^(?:подкасты(?: и шоу)?|аудиокниги|podcasts(?: & shows)?|audiobooks)$/.test(label(button)))continue;
                const parent=button.parentElement;
                const wrapper=parent?.children.length===1&&/^(?:DIV|SPAN)$/.test(parent.tagName)&&parent!==root?parent:button;
                next.add(wrapper);if(!hidden.has(wrapper))wrapper.setAttribute('data-cbp-hide-chip','');
                const selected=['aria-pressed','aria-selected','aria-checked'].some(key=>button.getAttribute(key)==='true');
                if(!selected){this.hiddenHomeSelection?.delete(button);continue;}
                this.hiddenHomeSelection||=new WeakSet();if(this.hiddenHomeSelection.has(button))continue;
                const group=button.closest('[role="tablist"],[role="group"],.Yt3NCcQ9MNQ6msx88cPe')||parent?.parentElement;
                const all=[...(group||root).querySelectorAll('button,[role="tab"],[role="checkbox"],a[href]')].find(el=>/^(?:все|всё|all)$/.test(label(el)));
                if(all){this.hiddenHomeSelection.add(button);all.click();}
            }
            for(const el of hidden)if(!next.has(el))el.removeAttribute('data-cbp-hide-chip');
            this.hiddenHomeChips=next;
        },
        scheduleHomeScan() {
            if(!this.settings?.hidePodcasts&&!this.settings?.hideRecommendations)return;
            clearTimeout(this.homeScanTimer);this.homeScanTimer=setTimeout(()=>this.scanHomeShelves(),120);
        },
        buildUI() {
            originalBuildUI.call(this);
            const section=document.createElement('div');section.id='cbp-studio';
            section.innerHTML=`<details><summary>Конструктор интерфейса</summary>
                ${this.toggle('hidePodcasts','Скрыть подкасты и аудиокниги')}${this.toggle('hideRecommendations','Скрыть рекомендации на главной')}
                ${this.toggle('hideSidebar','Скрыть правую панель')}${this.toggle('hideStore','Скрыть магазин и Premium')}
                <button data-studio="reset-interface">Вернуть стандартный интерфейс</button></details>
                <details><summary>Элементы и плеер</summary>
                ${this.slider('Скругление обложек','coverRadius',0,40,1,'px')}${this.slider('Размер обложек в карточках и плеере','coverScale',70,130,1,'%')}
                ${this.slider('Высота строк треков','rowHeight',40,88,1,'px')}${this.slider('Размер текста','fontSize',12,20,1,'px')}
                </details>`;
            this.menu.querySelector('footer').before(section);
            const edit=document.createElement('button');edit.dataset.studio='edit-background';edit.textContent='Настроить фон на экране';this.menu.querySelector('.cbp-upload').before(edit);
            this.menu.addEventListener('click',e=>{const action=e.target.closest('[data-studio]')?.dataset.studio;
                if(action==='edit-background')this.openBackgroundEditor();
                if(action==='reset-interface'){for(const k of Object.keys(STUDIO_DEFAULTS))this.settings[k]=STUDIO_DEFAULTS[k];this.save();this.syncUI();this.render();}
            });
            this.cacheSettingControls();this.syncUI();
        },
        async init() {
            this.studioStyle=document.createElement('style');document.head.append(this.studioStyle);
            await originalInit.call(this);
        },
        async render() {
            await originalRender.call(this);if(!this.studioStyle)return;
            this.renderStudio();
        },
        renderStudio() {
            const s=this.settings;
            const styleKey=JSON.stringify(Object.keys(STUDIO_DEFAULTS).map(k=>s[k]));
            if(styleKey===this.studioKey)return;this.studioKey=styleKey;
            const css=[];
            const homeKey=s.hidePodcasts+':'+s.hideRecommendations;if(homeKey!==this.homeVisibilityKey){this.homeVisibilityKey=homeKey;this.scanHomeShelves();}css.push('#main :is([data-cbp-hide-section],[data-cbp-hide-chip]){display:none!important}');
            if(s.hidePodcasts)css.push('[data-testid="home-page"] :is(.Shelf,section):has(a[href^="/show/"],a[href^="/episode/"],a[href^="/audiobook/"],a[href^="/book/"],a[href^="/chapter/"]){display:none!important}');
            if(s.hideRecommendations)css.push('[data-testid="home-page"] :is([data-testid="recommendation-section"],[data-testid="recommended-section"],section[data-uri*="recommendation"],.Shelf:has(a[href^="/genre/recommended"])) {display:none!important}');
            if(s.hideStore)css.push('#main :is(a[href^="/store"],a[href*="spotify.com/premium"],[data-testid="upgrade-button"],[data-testid="premium-upsell-link"],[aria-label="Маркетплейс"],[aria-label="Marketplace"],[title="Marketplace"],[title="Маркетплейс"]){display:none!important}');
            if(s.hideSidebar){
                css.push('#main :is(.Root__right-sidebar,.s8fIIxwITjOk1aFOxhPv,[data-testid="right-sidebar"],#Desktop_PanelContainer_Id){display:none!important}#main{--right-sidebar-width:0!important}#main .R1kU6b2KxZc8FWfbYf3m{grid-area:main-view/main-view/main-view/right-sidebar!important}');
            }
            css.push(`#main :is(.main-card-imageContainer,.main-card-imageContainer img,[data-testid="card-image"]){border-radius:${s.coverRadius}px!important}
                #main :is(.main-gridContainer-gridContainer,[data-testid="card-grid"]){grid-template-columns:repeat(auto-fill,minmax(min(100%,${Math.round(160*s.coverScale/100)}px),1fr))!important}
                #main :is(.main-trackList-trackListRow,[data-testid="tracklist-row"]){min-height:${s.rowHeight}px!important;height:${s.rowHeight}px!important}
                #main :is(.main-trackList-rowTitle,.main-trackList-rowSubTitle){font-size:${s.fontSize}px!important}
                #main :is(.main-nowPlayingWidget-coverArt,.main-nowPlayingWidget-coverArt img){width:${Math.round(56*s.coverScale/100)}px!important;height:${Math.round(56*s.coverScale/100)}px!important;border-radius:${s.coverRadius}px!important}`);
            this.studioStyle.textContent=STUDIO_CSS+css.join('\n');
        },
        openBackgroundEditor() {
            if(!this.image){this.notify('Сначала выбери фон',true);return;}
            this.showMenu(false);const before={y:this.settings.y,dim:this.settings.dim,blur:this.settings.blur};
            const editor=document.createElement('section');editor.id='cbp-bg-editor';editor.setAttribute('role','dialog');editor.setAttribute('aria-label','Редактор фона');
            editor.innerHTML='<div class="cbp-editor-tools"><strong>Перетаскивай фон вверх или вниз</strong><button data-editor="save">Сохранить</button><button data-editor="cancel">Отмена · Esc</button><label>Затемнение <input aria-label="Затемнение" type="range" min="0" max="100" data-edit="dim"></label><label>Размытие <input aria-label="Размытие" type="range" min="0" max="50" data-edit="blur"></label><output></output></div>';
            document.body.append(editor);this.backgroundEditor=editor;this.editingBackground=true;
            const paint=()=>{this.syncUI();this.render();editor.querySelector('output').textContent=`Положение по вертикали ${Math.round(this.settings.y)}%`;};
            let editorFrame=0;const update=()=>{if(!editorFrame)editorFrame=requestAnimationFrame(()=>{editorFrame=0;paint();});};
            editor.querySelector('[data-edit="dim"]').value=this.settings.dim*100;editor.querySelector('[data-edit="blur"]').value=this.settings.blur;
            const finish=save=>{cancelAnimationFrame(editorFrame);editorFrame=0;if(!save)Object.assign(this.settings,before);else{this.save();}editor.remove();document.removeEventListener('keydown',escape,true);this.backgroundEditor=null;this.editingBackground=false;paint();this.showMenu(true);};
            const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(false);}else if(e.key==='Tab'){const nodes=[...editor.querySelectorAll('button,input')];if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}}};document.addEventListener('keydown',escape,true);
            editor.onclick=e=>{const a=e.target.closest('[data-editor]')?.dataset.editor;if(a)finish(a==='save');};
            editor.oninput=e=>{const k=e.target.dataset.edit;if(k){this.settings[k]=Number(e.target.value)/(k==='dim'?100:1);update();}};
            let drag;
            editor.onpointerdown=e=>{if(e.target.closest('.cbp-editor-tools')||e.button!==0)return;drag={y:e.clientY,position:this.settings.y};editor.setPointerCapture(e.pointerId);};
            editor.onpointermove=e=>{if(!drag||!this.media)return;const m=this.media,iw=m.naturalWidth||m.videoWidth||innerWidth,ih=m.naturalHeight||m.videoHeight||innerHeight,overflow=ih*Math.max(innerWidth/iw,innerHeight/ih)-innerHeight;
                if(overflow<=0)return;
                this.settings.y=clamp(drag.position-(e.clientY-drag.y)/overflow*100,0,100);update();};
            editor.onpointerup=editor.onpointercancel=()=>drag=null;
            editor.querySelector('button').focus();paint();
        }
    });
    const STUDIO_CSS=`
        #cbp-studio button{white-space:normal}#cbp-studio input[type=color]{width:42px;height:30px;padding:0;margin-left:auto}
        #cbp-bg-editor{position:fixed;inset:0;z-index:100000;cursor:grab;touch-action:none;border:3px solid #b2c9ff;box-sizing:border-box}
        .cbp-editor-tools{position:absolute;bottom:20px;left:50%;transform:translateX(-50%);width:min(720px,90vw);background:#14171ff5;color:white;border:1px solid #ffffff30;border-radius:16px;padding:18px;display:flex;gap:12px;flex-wrap:wrap;cursor:default;font:14px system-ui}
        .cbp-editor-tools button,#cbp-import-preview button{font:inherit;color:inherit;background:#ffffff15;border:1px solid #ffffff30;border-radius:8px;padding:8px;cursor:pointer}
        .cbp-editor-tools strong{width:100%}.cbp-editor-tools label{display:flex;gap:8px;align-items:center}
        #cbp-import-preview{position:fixed;inset:0;z-index:100001;background:#000a;display:grid;place-items:center;font:14px system-ui;color:#f5f7ff}
        #cbp-import-preview article{width:min(600px,90vw);max-height:90vh;overflow:auto;background:#14171f;border:1px solid #ffffff30;border-radius:18px;padding:22px}
        #cbp-import-preview .cbp-import-art{height:200px;width:100%;object-fit:cover;border-radius:12px}#cbp-import-preview label{display:block;margin:14px 0}#cbp-import-preview button{margin:8px 8px 0 0}
    `;
