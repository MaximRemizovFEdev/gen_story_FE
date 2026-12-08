Изучил весь каталог `src/components/BookViewer`, связанные стили, API-типы и тесты. Сейчас рефакторинг действительно находится примерно посередине: вложенные компоненты уже переведены на TypeScript, но корневой компонент, основной хук, константы и тесты ещё остаются на JS/JSX.

## Что сейчас требует внимания

Основные проблемы:

- [BookViewer.jsx](C:/Maxim/story_kids_app/gen_story_FE/src/components/BookViewer/BookViewer.jsx) — 189 строк, почти достиг лимита и содержит сразу header, stage, состояния загрузки, controls и навигацию.
- [hooks.js](C:/Maxim/story_kids_app/gen_story_FE/src/components/BookViewer/hooks.js) — 334 строки и объединяет слишком много разных обязанностей:
  - загрузку книги;
  - навигацию;
  - свайпы;
  - скачивание;
  - закрытие по фону;
  - управление focus trap;
  - блокировку документа;
  - вычисление размера страницы;
  - обработку клавиатуры.
- [BookPage.tsx](C:/Maxim/story_kids_app/gen_story_FE/src/components/BookViewer/components/BookPage/BookPage.tsx) содержит `useState`, `useEffect`, callback-ref и обработчики прямо в компоненте, то есть пока не соответствует выбранному правилу.
- Стили `BookViewer` находятся двумя пересекающимися блоками в глобальном [styles.css](C:/Maxim/story_kids_app/gen_story_FE/src/styles.css:457) и [styles.css](C:/Maxim/story_kids_app/gen_story_FE/src/styles.css:764). Поздний блок переопределяет значительную часть раннего.
- [BookViewer.test.jsx](C:/Maxim/story_kids_app/gen_story_FE/src/components/BookViewer/BookViewer.test.jsx) — 307 строк, 14 сценариев разных уровней.
- Тесты лежат рядом с компонентом, а не в `__tests__`.
- `BookPageData` объявлен локально в `BookPage.tsx`, хотя создаётся корневым `BookViewer`.
- В API уже есть `NormalizedBookViewer`, поэтому заново описывать тип ответа не требуется.
- `PAGE_STYLE` типизировать немного сложнее обычного `CSSProperties`, потому что там пользовательские CSS-переменные.

## Предлагаемая структура

```text
BookViewer/
├── BookViewer.tsx
├── BookViewer.css
├── hooks.ts
├── constants.ts
├── types.ts
│
├── components/
│   ├── ViewerHeader/
│   │   └── ViewerHeader.tsx
│   │
│   ├── ViewerStage/
│   │   └── ViewerStage.tsx
│   │
│   ├── ViewerControls/
│   │   └── ViewerControls.tsx
│   │
│   ├── ViewerNavigation/
│   │   └── ViewerNavigation.tsx
│   │
│   └── BookPage/
│       ├── BookPage.tsx
│       ├── hooks.ts
│       └── components/
│           ├── Chevron/
│           │   └── Chevron.tsx
│           └── FittedSceneText/
│               ├── FittedSceneText.tsx
│               └── hooks.ts
│
└── __tests__/
    ├── BookViewer.test.tsx
    ├── BookViewer.accessibility.test.tsx
    ├── BookViewer.gestures.test.tsx
    ├── BookViewerSession.test.tsx
    └── fixtures.ts
```

Для `ViewerHeader`, `ViewerControls` и `ViewerNavigation` собственные `hooks.ts` не нужны, если они остаются чистыми презентационными компонентами: получили примитивные props, отрисовали JSX. Создавать пустой хук для каждого компонента было бы формальным усложнением.

## Разделение обязанностей

```text
BookViewer
    │
    ├── useBookViewer
    │     ├── загрузка и retry
    │     ├── состояние навигации
    │     ├── скачивание PDF
    │     ├── клавиатура и focus trap
    │     ├── свайпы и закрытие по фону
    │     └── размер и масштаб страницы
    │
    ├── ViewerHeader
    ├── ViewerStage
    │     └── BookPage
    │           └── useBookPage
    │                 ├── ошибка изображения
    │                 ├── раскрытие текста
    │                 └── высота панели
    ├── ViewerControls
    └── ViewerNavigation
```

### `BookViewer.tsx`

Оставить только:

- вызов `useBookViewer`;
- деструктуризацию результата;
- композицию дочерних компонентов;
- `createPortal`.

Целевой размер — примерно 60–100 строк.

### `hooks.ts` корневого компонента

Перевести в TypeScript и типизировать:

- `BookViewerProps`;
- `status` как union: `"loading" | "ready" | "error"`;
- refs;
- pointer, keyboard и change events;
- `book` через существующий `NormalizedBookViewer`;
- возвращаемое значение хука.

Внешним API оставить один `useBookViewer`. Внутри файла можно иметь небольшие приватные функции вроде `buildPages` и `isFreeArea`.

Если после переноса хук останется тяжёлым для чтения, лучше не создавать абстрактные `useFocusTrap.ts` и `useSwipe.ts` на верхнем уровне. Сначала стоит разнести UI по дочерним компонентам и посмотреть, какой объём действительно остаётся. Правило «один `hooks.ts` на компонент» тогда сохранится.

### `BookPage/hooks.ts`

Перенести из `BookPage.tsx`:

- `imageFailedFor`;
- `textExpanded`;
- `panelHeight`;
- эффект сброса при смене страницы;
- `panelRef`;
- `handleImageError`;
- `handleTextToggle`;
- вычисление положения и transform кнопки;
- тексты `aria-label`/`title`, если компонент должен только читать готовые значения.

После этого `BookPage.tsx` станет чистой разметкой.

### `types.ts`

Хранить типы, разделяемые несколькими файлами:

```ts
BookViewerProps
BookViewerStatus
BookPageData
CoverPageData
ScenePageData
```

`NormalizedBookViewer` импортировать из `src/types/ApiService`, не дублировать.

Типы, используемые только одним компонентом, можно оставлять рядом с ним. Например, `ViewerHeaderProps` допустимо объявить в `ViewerHeader.tsx`.

### `constants.ts`

Перевести `constants.js` в TS.

Оставить там только доменные и геометрические константы:

- размеры страницы;
- параметры текстовой панели;
- базовый размер шрифта;
- высоту строки;
- CSS custom properties.

Для `PAGE_STYLE` использовать тип, расширяющий `React.CSSProperties` пользовательскими переменными, а не `as any`.

## Декомпозиция JSX

Я бы выделил четыре простых компонента:

- `ViewerHeader` — закрытие, счётчик и скачивание.
- `ViewerStage` — loading/error/ready и контейнер страницы.
- `ViewerControls` — range и ошибка скачивания.
- `ViewerNavigation` — две боковые стрелки.

Не стоит дробить дальше на отдельные `CloseButton`, `DownloadButton`, `LoadingState` и `ErrorState`, пока они не переиспользуются или не получают собственную сложную логику. Это уже превратит архитектуру в слишком мелкую.

## Стили

Создать `BookViewer.css` и импортировать его из `BookViewer.tsx`.

Перенести туда:

- оба блока `.book-viewer*` из глобального `styles.css`;
- относящиеся к ним media queries;
- комментарии о физическом размере controls.

При переносе нужно не просто скопировать два блока, а объединить их с учётом каскада. Сейчас правила строк 764–820 переопределяют первоначальные правила строк 457–640. После объединения должны сохраниться именно итоговые вычисленные стили.

Глобальный `.visually-hidden` я бы оставил в `styles.css`: это общая утилита, а не стиль `BookViewer`.

На этом этапе CSS лучше оставить единым `BookViewer.css`, поскольку все вложенные компоненты используют одну BEM-систему `book-viewer__*`. Делить её на пять CSS-файлов пока не даст изоляции, но усложнит поиск итогового каскада.

## Тесты

Перенести тесты в `BookViewer/__tests__` и сразу перевести в `.tsx`.

Разделить текущий файл по назначению:

- `BookViewer.test.tsx`
  - загрузка;
  - retry;
  - смена книги;
  - stale response;
  - скачивание.
- `BookViewer.accessibility.test.tsx`
  - focus trap;
  - Escape;
  - восстановление `inert`, `aria-hidden` и overflow;
  - range.
- `BookViewer.gestures.test.tsx`
  - свайпы;
  - pointer cancel;
  - игнорирование выделенного текста;
  - навигация клавишами.
- `BookViewerSession.test.tsx`
  - истечение пользовательской сессии.
- `fixtures.ts`
  - книга;
  - `deferred`;
  - фабрика API-ошибок;
  - при необходимости pointer helper.

Для `BookPage` и `FittedSceneText` отдельные тестовые папки нужны только при появлении изолированных unit-тестов. Текущее поведение уже хорошо покрыто через публичный интерфейс `BookViewer`.

## Рекомендуемый порядок выполнения

1. Зафиксировать текущее поведение запуском тестов, typecheck и build.
2. Перевести `constants.js` → `constants.ts`.
3. Создать `types.ts` и определить discriminated union страниц.
4. Перевести `hooks.js` → `hooks.ts`.
5. Перевести `BookViewer.jsx` → `BookViewer.tsx`.
6. Вынести логику `BookPage` в его `hooks.ts`.
7. Декомпозировать корневой JSX на четыре презентационных компонента.
8. Перенести и объединить стили в `BookViewer.css`.
9. Перенести тесты в `__tests__`, перевести на TSX и разделить по ответственности.
10. Запустить `typecheck`, lint, тесты и production build.
11. Отдельно проверить адаптивность, focus trap, свайпы и скачивание PDF в браузере.

## Критерии готовности

- В каталоге нет `.js` и `.jsx`.
- Основные React-компоненты короче 200 строк.
- В компонентах нет `useState`, `useEffect`, вычислительных функций и сложных inline-обработчиков.
- Логика `BookPage` находится в его `hooks.ts`.
- Общая логика просмотрщика находится в корневом `hooks.ts`.
- Презентационные дочерние компоненты получают готовые значения и callbacks через props.
- Все стили `book-viewer__*` находятся в `BookViewer.css`.
- Все тесты находятся в `__tests__`.
- Поведение, accessibility и API-взаимодействие не изменились.
- Проходят `npm test`, `npm run typecheck`, `npm run lint` и `npm run build`.

Главный архитектурный принцип здесь: `BookViewer` должен стать компоновщиком, `useBookViewer` — контроллером сценария, `BookPage` — презентацией одной страницы с локальным `useBookPage`, а остальные дочерние компоненты — простыми отображениями готовых данных.


Обновлённый порядок работ:

2. Создать `types.ts`.
3. Перевести `constants.js` в `constants.ts`.
4. Перевести и типизировать `hooks.js` → `hooks.ts`.
5. Перевести `BookViewer.jsx` → `BookViewer.tsx`.
6. Перенести производные вычисления из компонента в хук.
7. Создать `BookViewer.css`, перенести туда все правила `.book-viewer*` и связанные media queries из `src/styles.css`, объединив пересекающиеся правила с сохранением итогового каскада.
8. Подключить `BookViewer.css` в `BookViewer.tsx` и удалить перенесённые правила из `src/styles.css`. Общую утилиту `.visually-hidden` оставить глобальной.
9. Переместить и разделить тесты в `__tests__`, перевести их на TSX.
10. Запустить typecheck, lint, тесты и production build.

Таким образом, `src/styles.css` становится единственным исключением из ограничения на каталог `BookViewer`: его изменение нужно только для удаления перенесённых стилей.