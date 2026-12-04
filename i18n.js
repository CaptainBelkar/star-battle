/* Star Battle — English and Russian interface strings */
(function () {
  'use strict';

  const messages = {
    appDescription: ['Star Battle puzzles for phones and desktop browsers, with randomly generated, uniquely solvable grids.', 'Головоломки Star Battle для телефонов, планшетов и компьютеров. У каждой случайной головоломки ровно одно решение.'],
    loading: ['Loading…', 'Загрузка…'],
    crafting: ['Crafting a puzzle…', 'Создаём головоломку…'],
    generateError: ['Could not generate a puzzle — try again.', 'Не удалось создать головоломку. Попробуйте ещё раз.'],
    elapsed: ['Elapsed time', 'Прошло времени'],
    fitBoard: ['Fit board', 'Показать всё поле'],
    board: ['Star Battle board', 'Поле Star Battle'],
    practiceBoard: ['Star Battle practice board', 'Тренировочное поле Star Battle'],
    difficulty: ['Difficulty', 'Уровень'],
    easy: ['Easy', 'Лёгкий'],
    medium: ['Medium', 'Средний'],
    hard: ['Hard', 'Сложный'],
    expert: ['Expert', 'Эксперт'],
    master: ['Master', 'Мастер'],
    daily: ['Daily', 'Задача дня'],
    dailySolved: ['Daily, solved today', 'Задача дня решена'],
    dailyUnsolved: ['Daily, unsolved today', 'Задача дня ещё не решена'],
    actions: ['Actions', 'Действия'],
    undo: ['Undo', 'Отменить'],
    repeat: ['Repeat', 'Вернуть'],
    redoLabel: ['Repeat (redo)', 'Вернуть отменённый ход'],
    hint: ['Hint', 'Подсказка'],
    hintBalance: ['Hint, {count} remaining', 'Подсказка. Осталось: {count}'],
    hintPanel: ['Puzzle hint', 'Подсказка к головоломке'],
    dismiss: ['Dismiss', 'Закрыть'],
    explain: ['Explain', 'Объяснить'],
    apply: ['Apply', 'Применить'],
    help: ['Help', 'Правила'],
    instructions: ['Instructions', 'Как играть'],
    more: ['More', 'Ещё'],
    done: ['Done', 'Готово'],
    close: ['Close', 'Закрыть'],
    play: ['Play', 'Играть'],
    playPuzzle: ['Play puzzle', 'К головоломке'],
    practice: ['Practice', 'Тренировка'],
    tryPractice: ['Try practice', 'Потренироваться'],
    exitPractice: ['Exit practice', 'Выйти из тренировки'],
    controls: ['Controls', 'Управление'],
    controlsLabel: ['How to control the board', 'Управление игровым полем'],
    mouseControls: [
      '<b>Click an empty cell</b> to place <b>✕</b>. Click <b>✕</b> to place <b>★</b>. Click <b>★</b> to clear it. <b>Click and hold</b> to place <b>★</b>. Drag from an empty cell to add <b>✕</b>, or from <b>✕</b> to remove them.',
      'Щелчок левой кнопкой меняет знак: <b>пусто → ✕ → ★ → пусто</b>. Чтобы сразу поставить <b>★</b>, удерживайте левую кнопку над клеткой. Ведите курсор с зажатой кнопкой: начните с пустой клетки, чтобы поставить <b>✕</b>, или с клетки с крестиком, чтобы стирать крестики.'
    ],
    touchControls: [
      '<b>Tap an empty cell</b> to place <b>✕</b>. Tap <b>✕</b> to place <b>★</b>. Tap <b>★</b> to clear it. <b>Long-press</b> to place <b>★</b>. Drag from an empty cell to add <b>✕</b>, or from <b>✕</b> to remove them. Pinch to zoom, then move two fingers to pan. Tap <b>1×</b> to fit the board.',
      'Касание меняет знак: <b>пусто → ✕ → ★ → пусто</b>. Удерживайте палец на клетке, чтобы сразу поставить <b>★</b>. Ведите пальцем от пустой клетки, чтобы ставить <b>✕</b>, или от клетки с крестиком, чтобы стирать крестики. Сводите или разводите два пальца для изменения масштаба. Ведите обоими пальцами вместе, чтобы сдвинуть увеличенное поле. Кнопка <b>1×</b> снова показывает всё поле.'
    ],
    mouseControlsShort: ['<b>Click</b> to cycle · <b>Drag</b> to add or remove <b>✕</b>', '<b>Щелчок:</b> пусто → ✕ → ★ → пусто · <b>Ведите с зажатой кнопкой</b>, чтобы ставить или стирать ✕'],
    keyboardControls: ['<kbd>Arrows</kbd> move · <kbd>Space</kbd> or <kbd>Enter</kbd> cycle · <kbd>X</kbd> toggle <b>✕</b> · <kbd>S</kbd> toggle <b>★</b> · <kbd>H</kbd> hint', '<kbd>Стрелки</kbd> — выбор клетки · <kbd>Пробел</kbd> или <kbd>Enter</kbd> — смена знака · <kbd>X</kbd> — поставить или убрать ✕ · <kbd>S</kbd> — поставить или убрать ★ · <kbd>H</kbd> — подсказка'],
    keyboardHeading: ['Keyboard controls', 'Клавиатура'],
    keyboardBoard: ['Focus a cell or hover over it: {controls} · <kbd>Z</kbd> undo · <kbd>Y</kbd> repeat.', 'Выберите клетку или наведите на неё курсор: {controls} · <kbd>Z</kbd> — отменить ход · <kbd>Y</kbd> — вернуть ход.'],
    keyboardHistory: ['<kbd>Ctrl/⌘</kbd> + <kbd>Z</kbd> undoes and <kbd>Ctrl/⌘</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> repeats while the puzzle is active.', '<kbd>Ctrl/⌘</kbd> + <kbd>Z</kbd> отменяет ход, а <kbd>Ctrl/⌘</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> возвращает его.'],
    hintGuideTitle: ['How to get hints', 'Как получить подсказки'],
    hintGuideUse: ['You start with {start} hint credits shared across all difficulties. Opening a hint costs one credit. Choose Explain to see why it works, and Apply if you want the game to make the move.', 'В начале у вас {start} подсказки на все уровни сложности. Открытие подсказки тратит одну из них. Нажмите «Объяснить», чтобы узнать причину, и «Применить», если хотите выполнить подсказанный ход.'],
    hintGuideEarn: ['The first solve of each puzzle earns +{standard} on Easy, Medium or Hard; +{advanced} on Expert or Master; or +{daily} for Daily. Practice and repeat solves do not earn credits.', 'За первое решение каждой головоломки вы получаете +{standard} на лёгком, среднем или сложном уровне, +{advanced} на уровнях «Эксперт» и «Мастер» или +{daily} за задачу дня. Тренировка и повторные решения подсказок не дают.'],
    rulesIntro: ['Place <b>★</b> so every row, column and region is satisfied.', 'Расставьте звёзды по правилам ниже. Крестиками <b>✕</b> можно отмечать клетки, где звёзд быть не может. Для решения крестики не обязательны.'],
    rulesLines: ['Every <b>row</b> and <b>column</b> holds exactly {amount}.', 'В каждой <b>строке</b> и каждом <b>столбце</b> должно быть ровно {amount}.'],
    rulesRegion: ['Every <b>coloured region</b> holds exactly {amount} as well.', 'В каждой <b>области, выделенной границами</b>, тоже должно быть ровно {amount}.'],
    rulesTouch: ['<b>★</b> can <b>never touch</b> — even diagonally.', '<b>Звёзды не могут стоять в соседних клетках</b>, даже если клетки соприкасаются только углами.'],
    legendStar: ['Placed', 'Звезда'],
    legendMark: ['Ruled out', 'Клетка без звезды'],

    countersLabel: ['Stars needed for the selected cell’s groups', 'Сколько звёзд нужно в группах выбранной клетки'],
    counterRow: ['Row {n}', 'Строка {n}'],
    counterColumn: ['Col {n}', 'Столбец {n}'],
    counterRegion: ['Region', 'Область'],
    counterLeft: ['{group}: {n}★ left', '{group}: ещё {n}★'],
    counterExtra: ['{group}: {n}★ extra', '{group}: лишних ★ — {n}'],
    cellCoordinates: ['Row {row}, column {column}, region {region}', 'Строка {row}, столбец {column}, область {region}'],
    cellEmpty: ['empty', 'пусто'],
    cellStar: ['star', 'звезда'],
    cellMark: ['marked', 'отмечено крестиком'],
    cellAuto: ['auto-marked', 'отмечено автоматически'],
    cellTouch: ['touching another star', 'соприкасается с другой звездой'],
    cellExcess: ['too many stars in its row, column, or region', 'слишком много звёзд в строке, столбце или области'],
    cellBlocked: ['no room for more stars in its row, column, or region', 'нет места для нужных звёзд в строке, столбце или области'],
    cellTarget: ['highlighted cell', 'выделенная клетка'],
    cellSource: ['highlighted group', 'выделенная группа'],
    starsPlaced: ['{placed} of {total} stars placed', 'Звёзд на поле: {placed} из {total}'],
    starsTouch: ["Stars can't touch — fix the highlighted ones", 'Звёзды не должны соприкасаться. Переставьте выделенные.'],
    starsOverflow: ['Too many stars in a row, column or region', 'Слишком много звёзд в строке, столбце или области'],
    starsBlocked: ['Highlighted ✕ leave no room for the required ★', 'Выделенные ✕ не оставляют места для нужных ★'],
    solvedIn: ['Solved in {time}!', 'Решено за {time}!'],
    practiceStatus: ['Practice · One ★ per row, column and region', 'Тренировка · Одна ★ в каждой строке, столбце и области'],
    practiceMarkMouse: ['1 of 2 · The two-cell region needs a ★ in this row. Drag across the two solid outlines, or use the arrows and press X on both.', '1 из 2 · Обе клетки выделенной области в верхней строке. В одной из них будет звезда, значит в двух остальных клетках строки звёзд не будет. Проведите по обведённым клеткам с зажатой левой кнопкой или выберите их стрелками и нажмите X на каждой.'],
    practiceMarkTouch: ['1 of 2 · The two-cell region needs a ★ in this row. Swipe across the two solid outlines to mark those cells ✕.', '1 из 2 · Обе клетки выделенной области в верхней строке. В одной из них будет звезда, значит в двух остальных клетках строки звёзд не будет. Проведите пальцем по двум обведённым клеткам, чтобы поставить ✕.'],
    practiceStarMouse: ['2 of 2 · Column 1 already has a ★. Click and hold the outlined cell, or select it and press S.', '2 из 2 · В первом столбце уже есть звезда. Из двух клеток той же области подходит только обведённая. Чтобы поставить туда ★, удерживайте левую кнопку мыши над этой клеткой или выберите её и нажмите S.'],
    practiceStarTouch: ['2 of 2 · Column 1 already has a ★. Hold the outlined cell for ★, or use the tap cycle.', '2 из 2 · В первом столбце уже есть звезда. Из двух клеток той же области подходит только обведённая. Удерживайте палец на ней, чтобы поставить ★, или коснитесь её дважды: сначала ✕, затем ★.'],
    practiceComplete: ['You used a region to rule out cells and a column to place a ★. You’re ready to play!', 'Правило области помогло исключить две клетки, а правило столбца — найти место для звезды. Теперь можно решать головоломку!'],

    unitRow: ['row {n}', 'строка {n}'],
    unitColumn: ['column {n}', 'столбец {n}'],
    unitRegion: ['region {n}', 'область {n}'],
    lookTouching: ['Look around the highlighted ★.', 'Посмотрите на клетки вокруг выделенной ★.'],
    lookGroups: ['Look at the two highlighted groups.', 'Посмотрите на две выделенные группы.'],
    lookUnit: ['Look at {group}.', 'Посмотрите на выделенную группу ({group}).'],
    hintUsed: ['One hint used.', 'Потрачена одна подсказка.'],
    hintTouching: ['The outlined cells touch the highlighted ★.', 'Обведённые клетки граничат с выделенной ★ по стороне или углу.'],
    hintFull: ['All the required ★ are already in {group}.', 'В группе ({group}) уже есть все нужные ★.'],
    hintSpace: ['The remaining ★ in {group} need every open cell.', 'В группе ({group}) свободных клеток ровно столько, сколько ещё нужно ★.'],
    hintOverlap: ['The remaining ★ in {group} can only go in {other}, which needs exactly that many ★.', 'Все оставшиеся ★ группы ({group}) могут стоять только в другой группе ({other}), где нужно ровно столько же ★.'],
    hintArrangementsPlace: ['Every valid arrangement in {group} puts ★ in the outlined cells.', 'При любой допустимой расстановке в группе ({group}) в обведённых клетках будут ★.'],
    hintArrangementsMark: ['No valid arrangement in {group} puts ★ in the outlined cells.', 'Ни при одной допустимой расстановке в группе ({group}) в обведённых клетках не будет ★.'],
    hintSurrounded: ['Wherever the remaining ★ go in {group}, a ★ in any outlined cell would touch one.', 'При любой допустимой расстановке в группе ({group}) ★ в обведённой клетке коснулась бы другой ★.'],
    hintGroup: ['The remaining ★ in the two highlighted groups fill the required counts in the groups they cross.', 'Оставшиеся ★ двух выделенных групп заполнят все места для ★ в группах, с которыми они пересекаются.'],
    hintConflict: ['Clear the {symbol} from the outlined cell. The current marks leave no solution.', 'Уберите {symbol} из обведённой клетки. С текущими отметками решить головоломку нельзя.'],
    hintForced: ['A ✕ in the outlined cell would leave no solution.', 'Если поставить ✕ в обведённой клетке, решения не будет.'],
    hintPossible: ['One solution that fits your current marks places ★ in the outlined cell.', 'В одном из решений с текущими отметками в обведённой клетке стоит ★.'],
    hintAction: ['Place {symbol} in each outlined cell.', 'Поставьте {symbol} в каждой обведённой клетке.'],
    hintNotFound: ['No hint found. Check the ★ and ✕ on your board.', 'Подсказка не найдена. Проверьте ★ и ✕ на поле.'],
    hintApplied: ['Hint applied', 'Подсказка применена'],

    settings: ['Settings', 'Настройки'],
    systemLanguage: ['Browser default', 'Как в браузере'],
    setting_sound: ['Sound effects', 'Звуки'],
    setting_sound_description: ['Soft blips as you play', 'Звук при каждом ходе'],
    setting_haptics: ['Vibration', 'Вибрация'],
    setting_haptics_description: ['A tiny buzz on each move', 'Лёгкая вибрация при ходе'],
    setting_autoMark: ['Auto-mark', 'Автоотметки'],
    setting_autoMark_description: ['Cross out blocked cells', 'Помечать крестиками клетки вокруг звёзд'],
    setting_colorblind: ['Colorblind mode', 'При дальтонизме'],
    setting_colorblind_description: ['Distinct colors and clearer borders', 'Различимые цвета и чёткие границы'],
    setting_starCounters: ['★ counters', 'Счётчики ★'],
    setting_starCounters_description: ['Show ★ left in the selected row, column and region', 'Сколько ★ ещё нужно в строке, столбце и области выбранной клетки'],
    setting_relaxedMode: ['Relaxed mode', 'Спокойный режим'],
    setting_relaxedMode_description: ['Hide the clock until you solve', 'Показывать время только после решения'],
    colorScheme: ['Color scheme', 'Цветовая схема'],
    theme_night: ['Night', 'Ночь'],
    theme_daylight: ['Daylight', 'День'],
    theme_ocean: ['Ocean', 'Океан'],
    theme_forest: ['Forest', 'Лес'],
    theme_sunset: ['Sunset', 'Закат'],
    theme_mono: ['Mono', 'Монохром'],
    theme_candy: ['Candy', 'Леденец'],
    theme_slate: ['Slate', 'Сланец'],
    theme_mint: ['Mint', 'Мята'],
    theme_sepia: ['Sepia', 'Сепия'],

    statistics: ['Statistics', 'Статистика'],
    statisticsIntro: ['Puzzles solved: {count} · Best times without hints', 'Решено: {count} · Лучшее время без подсказок'],
    dailyStreaks: ['Daily streaks', 'Серии решений задач дня'],
    streakCurrent: ['Current', 'Текущая'],
    streakLongest: ['Longest', 'Рекордная'],
    dayCount: [
      { one: '{count} day', other: '{count} days' },
      { one: '{count} день', few: '{count} дня', many: '{count} дней', other: '{count} дня' }
    ],
    statsByDifficulty: ['Statistics by difficulty', 'Статистика по уровням'],
    bestTime: ['Best time', 'Лучшее время'],
    solvedColumn: ['Solved', 'Решено'],
    resetStats: ['Reset stats', 'Сбросить статистику'],
    confirmResetStats: ['Reset statistics?', 'Сбросить статистику?'],
    resetStatsEffect: ['This clears your solved counts, best times and Daily streaks.', 'Обнулятся счётчики решённых задач, рекорды времени и серии решений задач дня.'],
    keepStats: ['Keep stats', 'Не сбрасывать'],
    statsReset: ['Stats reset', 'Статистика сброшена'],
    confirmNew: ['Start a new puzzle?', 'Начать новую головоломку?'],
    keepPlaying: ['Keep playing', 'Продолжить игру'],
    newPuzzle: ['New puzzle', 'Новая головоломка'],
    randomPuzzle: ['Random puzzle', 'Случайная головоломка'],
    leaveDaily: ['Leave the daily puzzle and start a random {difficulty} puzzle?', 'Открыть случайную головоломку? Уровень: {difficulty}. Ваши ходы в задаче дня сохранятся.'],
    replacePuzzle: ['Start a fresh {difficulty} puzzle? Your progress will be lost.', 'Уровень: {difficulty}. Текущий прогресс будет потерян.'],
    puzzleOptions: ['Puzzle options', 'Параметры головоломки'],
    resetPuzzleEffect: ['Reset clears this board and timer. Undo can restore them.', 'Сброс очищает текущее поле и обнуляет таймер. Чтобы вернуть поле и время, нажмите «Отменить».'],
    resetPuzzle: ['Reset this puzzle', 'Сбросить головоломку'],
    backToPuzzle: ['Back to puzzle', 'К головоломке'],

    signIn: ['Continue with GitHub', 'Войти через GitHub'],
    signOut: ['Sign out', 'Выйти'],
    usage: ['Share usage statistics', 'Делиться статистикой игры'],
    usageDescription: ['Counts play and active time using a random browser ID. Your account and puzzle moves are not sent with it.', 'Случайный идентификатор браузера помогает подсчитать игроков и время игры. В статистике нет данных аккаунта и ваших ходов.'],
    signInIncomplete: ['GitHub sign-in did not finish. Try again.', 'Вход через GitHub не завершён. Попробуйте ещё раз.'],
    signInUnavailable: ['GitHub sign-in is unavailable. Try again online.', 'Вход через GitHub недоступен. Попробуйте снова при подключении к сети.'],
    signInConnection: ['Could not connect to GitHub sign-in.', 'Не удалось подключиться для входа через GitHub.'],
    signOutError: ['Could not sign out. Try again online.', 'Не удалось выйти. Попробуйте снова при подключении к сети.'],
    playerActivity: ['Player activity', 'Активность игроков'],
    activityNotConfigured: ['Player activity is not configured for this site.', 'Статистика игроков на этом сайте не настроена.'],
    activitySignIn: ['Sign in with the owner’s GitHub account to view player activity.', 'Чтобы посмотреть активность игроков, войдите через аккаунт GitHub владельца.'],
    activityAccessDenied: ['Only the dashboard owner can view player activity.', 'Статистика доступна только владельцу.'],
    activitySessionExpired: ['Your session expired. Sign out, then sign back in.', 'Срок сеанса истёк. Выйдите и войдите снова.'],
    tryAgain: ['Try again', 'Повторить попытку'],
    activityPeriod: ['Period', 'Период'],
    periodWeek: ['Last 7 days', 'Последние 7 дней'],
    periodMonth: ['Last 30 days', 'Последние 30 дней'],
    periodAll: ['All time', 'За всё время'],
    activityDescription: ['Browser counts estimate players. Active time excludes background tabs and idle time after one minute.', 'Число браузеров даёт оценку числа игроков. Время в фоновой вкладке и простой дольше минуты не учитываются.'],
    activityLoading: ['Loading activity…', 'Загружаем статистику…'],
    activityError: ['Activity couldn’t load. Try again online.', 'Не удалось загрузить статистику. Попробуйте снова при подключении к сети.'],
    activityTotals: ['Activity totals', 'Общая активность'],
    activityBrowsers: ['Playing browsers', 'Браузеры игроков'],
    activityTime: ['Active time', 'Время игры'],
    activityStarts: ['Puzzle starts', 'Начатые задачи'],
    activitySolves: ['Puzzles solved', 'Решённые задачи'],
    activityByDifficulty: ['Activity by difficulty', 'Активность по уровням'],
    startsColumn: ['Starts', 'Начато'],

    shareResult: ['Share result', 'Поделиться результатом'],
    copyResult: ['Copy result', 'Копировать результат'],
    copyDailyResult: ['Copy Daily result', 'Копировать результат дня'],
    shareTextLabel: ['Daily result to copy', 'Результат задачи дня для копирования'],
    shareTitle: ['Star Battle Daily', 'Star Battle · Задача дня'],
    shareTime: ['Solved in {time}', 'Решено за {time}'],
    hintsUsed: [
      { one: '{count} hint used', other: '{count} hints used' },
      { one: 'Использована {count} подсказка', few: 'Использованы {count} подсказки', many: 'Использовано {count} подсказок', other: 'Использовано {count} подсказки' }
    ],
    resultCopied: ['Result copied.', 'Результат скопирован.'],
    copyBelow: ['Copy the result below.', 'Скопируйте результат из поля ниже.'],
    solvedTitle: ['Solved!', 'Решено!'],
    starsPerLine: ['{n}★ per line', '{n}★ на группу'],
    winStars: ['Stars', 'Звёзды'],
    winHints: ['Hints', 'Подсказки'],
    winBest: ['Best', 'Рекорд'],
    winRecord: ['New!', 'Новый!'],
    winStreak: ['Daily streak: {days}', 'Задачи дня решены подряд: {days}'],
    nextPuzzle: ['Next puzzle', 'Следующая задача']
  };

  let language;
  let plurals;
  let numbers;
  let shortDates;

  function preference(value) {
    return value === 'en' || value === 'ru' ? value : 'system';
  }

  function use(value) {
    let next = preference(value);
    if (next === 'system') {
      const supported = (navigator.languages?.length ? navigator.languages : [navigator.language])
        .map(locale => (locale || '').split('-')[0].toLowerCase());
      next = supported.find(locale => locale === 'en' || locale === 'ru') || 'en';
    }
    if (next === language) return false;
    language = next;
    document.documentElement.lang = language;
    plurals = new Intl.PluralRules(language);
    numbers = new Intl.NumberFormat(language);
    shortDates = new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return true;
  }

  function t(key, values) {
    const entry = messages[key][language === 'ru' ? 1 : 0];
    const text = typeof entry === 'string' ? entry : (entry[plurals.select(values.count)] || entry.other);
    return values ? text.replace(/\{(\w+)\}/g, (_, name) => values[name]) : text;
  }

  function apply(root) {
    for (const el of root.querySelectorAll('[data-i18n], [data-i18n-label], [data-i18n-title]')) {
      if (el.dataset.i18n) el.textContent = t(el.dataset.i18n);
      if (el.dataset.i18nLabel) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
      if (el.dataset.i18nTitle) el.title = t(el.dataset.i18nTitle);
    }
  }

  function shortDate(date) {
    const time = Date.parse(date + 'T12:00:00Z');
    return Number.isFinite(time) ? shortDates.format(time) : date;
  }

  function time(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = String(total % 60).padStart(2, '0');
    return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + seconds : minutes + ':' + seconds;
  }

  window.SBI18n = {
    t, use, apply, preference,
    number: value => numbers.format(value), shortDate, time
  };
})();
