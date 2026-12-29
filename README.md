# Custom Background Lite for Spicetify

[Русский](#русский) · [English](#english)

## Русский

Оформление настольного Spotify. Поставь свою картинку, GIF или зацикленное видео без звука на фон. Настрой размытие, затемнение, прозрачность панелей и цвет текста. Фон и настройки хранятся на устройстве. Статичную картинку можно загружать при старте по настройке.

- **Alt+B** — настройки оформления.
- **Alt+P** — экспорт в JSON или импорт с предпросмотром.

- **Панель текста** — выбор переводчика, расположение текста, оформление, замена боковой панели и караоке. Сначала используются метки слогов Spicy Lyrics, затем метки Spotify. Без меток выделяется строка целиком, если не включено приблизительное караоке. Отсчёт во время проигрыша появляется автоматически. Ширину можно менять перетягиванием левой границы или стрелками при фокусе на ней. Кнопка RU включает перевод и скрывается для русских песен. Полноэкранный режим открывается из заголовка панели, выход по Esc.
- **Фон Spotify** — фоновый Canvas и цвет интерфейса под трек. В разделе **Дополнительно** доступны предзагрузка Canvas и кэш переводов (1–500 МБ).
- **Alt+V** — правая панель с текстом песни, синхронизацией по строкам и русским переводом. Режим воспроизведения выбираешь в Spotify. При включении клипа панель оставляет штатное видео видимым. Canvas ставится на паузу вместе с музыкой. Цвет текста зависит от Canvas или обложки, затемнение и размытие регулируются отдельно. В аудиорежиме текст следующей песни и включённый перевод загружаются заранее. В режиме MyMemory строки обеих песен отправляются в онлайн-сервис.
- При смене трека Lite сразу отменяет свои старые загрузки и ждёт 650 мс перед запуском новых. Когда Spotify показывает клип, Lite отключает Canvas и предзагрузку следующего трека. Воспроизведением клипа управляет Spotify.
- В разделе **Дополнительно → Журнал переключений** видны последние 100 событий текущего сеанса Lite. Время указано с момента загрузки страницы. Номер после # обозначает смену трека. Запись о 650 мс означает окончание ожидания Lite, она не подтверждает запуск видео. Журнал не содержит названий песен и не сохраняется после перезагрузки.
- В настройках панели доступны романизация корейского и японского, режим «Только перевод», единый переключатель подсветки, градиента и матового стекла. Для чтения кандзи загружается словарь Kuromoji с jsDelivr (~18 МБ). При отсутствии Canvas обложка плавно движется. При сворачивании окна панель приостанавливает анимации и предзагрузку.

### Установка

1. Установи настольный Spotify и [Spicetify](https://spicetify.app/docs/getting-started/).
2. Скачай [custom-bg.js](https://raw.githubusercontent.com/stepashilochvostov467/spicetify-custom-background-lite/main/custom-bg.js) и положи его в папку Extensions. На Windows это обычно `%APPDATA%\spicetify\Extensions`.
3. Примени расширение.

```powershell
spicetify config extensions custom-bg.js
spicetify apply
```

Если уже пользуешься Full или Native, сначала сохрани копию текущего файла. У вариантов одинаковое имя файла, для работы выбери один.

## English

Customize desktop Spotify with a local image, GIF or muted looping video. Adjust blur, dimming, panel transparency and text color. Settings and wallpapers stay on your device. Static wallpapers can load on startup if enabled.

- **Alt+B** opens appearance settings.
- **Alt+P** exports your appearance to JSON or imports one with a preview.

- **Alt+V** opens the lyrics sidebar with line sync and Russian translation. The sidebar leaves playback mode under Spotify’s control and keeps native music videos visible. Canvas pauses with playback. Text color adapts to Canvas or cover art, with separate dim and blur controls. Lyrics and enabled translations are prepared for the next track. MyMemory sends lines from both tracks to its online service.
- Panel options include Korean and Japanese romanization, translation-only view, and a single switch for glow, gradient and frosted glass. Kanji readings use a Kuromoji dictionary from jsDelivr (~18 MB). Cover motion replaces missing Canvas. Minimizing pauses animation and prefetching.

Install desktop Spotify and [Spicetify](https://spicetify.app/docs/getting-started/). Download [custom-bg.js](https://raw.githubusercontent.com/stepashilochvostov467/spicetify-custom-background-lite/main/custom-bg.js), copy it into the Spicetify Extensions directory, and run the commands above. Back up your existing file if you use Full or Native. Install one edition at a time.

```sh
npm ci
npm run build
npm test
```

MIT license.
