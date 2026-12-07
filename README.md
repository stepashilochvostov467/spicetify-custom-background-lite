# Custom Background Lite for Spicetify

[Русский](#русский) · [English](#english)

## Русский

Оформление настольного Spotify. Поставь свою картинку, GIF или зацикленное видео без звука на фон. Настрой размытие, затемнение, прозрачность панелей, цвет текста и размер обложек. Фон и настройки хранятся на устройстве. Статичную картинку можно загружать при старте по настройке.

- **Alt+B** — настройки оформления.
- **Alt+P** — экспорт в JSON или импорт с предпросмотром.

В Lite убраны боковая панель текста, перевод и интеграция с клипами. Штатные функции Spotify доступны через сам Spotify.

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

Customize desktop Spotify with a local image, GIF or muted looping video. Adjust blur, dimming, panel transparency, text color and artwork size. Settings and wallpapers stay on your device. Static wallpapers can load on startup if enabled.

- **Alt+B** opens appearance settings.
- **Alt+P** exports your appearance to JSON or imports one with a preview.

Lite removes the custom lyrics sidebar, translation and music video integration. Spotify's own features are available through Spotify.

Install desktop Spotify and [Spicetify](https://spicetify.app/docs/getting-started/). Download [custom-bg.js](https://raw.githubusercontent.com/stepashilochvostov467/spicetify-custom-background-lite/main/custom-bg.js), copy it into the Spicetify Extensions directory, and run the commands above. Back up your existing file if you use Full or Native. Install one edition at a time.

```sh
npm ci
npm run build
npm test
```

MIT license.
