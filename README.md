# Viceburg

Проект сохраняет полный движок Twine-игры Vice и постепенно переносит его игровые системы на собственные правила и интерфейс из `docs/GAME_MECHANICS.md`. Android-приложение запускает игру офлайн в WebView.

## Основные каталоги

- `upstream/original/viceburg_mod_clean.html` — исходная игра Vice.
- `upstream/overrides/*.twee` — изменённые существующие passage-сцены.
- `upstream/passages/*.twee` — новые игровые passage-сцены.
- `upstream/modules/player-life.js` — стартовый NPC-профиль, работа, смены, квест, зарплата и аренда.
- `upstream/overrides/custom-ui.css` — стили новых экранов.
- `android/` — Android WebView и доступ к Media через системный выбор папки.
- `localization/` — русская локализация оригинального Vice.
- `tools/build_game.py` — формирует игровой HTML из оригинала и активных изменений.
- `docs/GAME_MECHANICS.md` — согласованная спецификация.
- `docs/agent/NEW_GAME_PROGRESS.md` — выполненные части, проверки и оставшаяся работа.

## Сборка и локальные проверки

Для Android-сборки нужны JDK 17 и Android SDK 35+. Из каталога `android/`:

```powershell
gradle :app:assembleDebug
```

Сначала можно собрать игровой HTML и запустить проверки:

```powershell
python tools/build_game.py
$env:PYTHONUTF8='1'; python -m unittest discover -s tests -v
node --check upstream/modules/player-life.js
node tests/test_life_runtime.cjs
node tests/test_localization_runtime.cjs
node tests/test_media_runtime.cjs
node tests/test_cheats_runtime.cjs
```

## Media и сохранения

Папку Media выбирают в Android-приложении через системное окно выбора каталога; доступ сохраняется после перезапуска. Игра читает пользовательские изображения и видео, включая диапазонные запросы для крупных файлов. Резервные копии сохранений экспортируются в `Media/backup`. Файлы пользователя не включаются в репозиторий.

## Состояние проекта

Сейчас настроены новое прохождение, начальный состав из 60 взрослых NPC, первый квест, вакансии, смены, ежемесячная зарплата и аренда. Остальные системы Vice пока сохраняются в оригинальном виде; их адаптация под новую спецификацию и единый интерфейс продолжается. Локальные проверки не заменяют запуск игры в браузере или на Android-устройстве. APK следует считать проверяемой сборкой, пока такой запуск не выполнен.
