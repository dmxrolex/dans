// Interface language (Settings → Language). English is the source text; other
// languages are dictionaries keyed by the exact English string, plus a few patterns
// for strings with numbers or names in them.
//
// Instead of wrapping every string in every module, a MutationObserver translates
// the page as it changes: text nodes and the aria-label / placeholder / title /
// data-tip attributes whose whole (trimmed) text is a known English string. Anything
// inside [data-noi18n] (chat messages, player names) is never touched, so what
// people write stays as they wrote it. Canvas text (signs in the 3D club) stays English.
//
// Add a language: add it to LANGS and give it a dictionary in DICTS.
//
//   import { initI18n, t, getLang, setLang, LANGS } from './i18n.js';
//   initI18n(tg);            // once, at start
//   t('Saved')               // for strings that never touch the DOM (alerts, share text)

export const LANGS = [
  { id: 'en', name: 'English' },
  { id: 'ru', name: 'Русский' },
];
const KEY = 'club.lang';

const RU = {
  // planets (2026-12-08)
  'Planets': 'Планеты',
  'Planet': 'Планета',
  'Live now': 'Сейчас',
  'Public parties with people in them. Tap one to go.': 'Открытые вечеринки, где сейчас есть люди. Нажми, чтобы пойти.',
  'Home': 'Дом',
  'Your planet': 'Твоя планета',
  'You live here': 'Ты живёшь здесь',
  'Explore': 'Обзор',
  'No planets yet': 'Планет пока нет',
  'Nothing else out here yet': 'Больше здесь пока ничего нет',
  'Create one': 'Создать',
  'New planet': 'Новая планета',
  'Edit planet': 'Изменить планету',
  'Planet name': 'Название планеты',
  'Bio': 'О планете',
  'Telegram channel': 'Telegram-канал',
  'Add bot': 'Добавить бота',
  'Create': 'Создать',
  'Delete planet': 'Удалить планету',
  'Parties': 'Вечеринки',
  'Members': 'Участники',
  'No parties yet': 'Вечеринок пока нет',
  'New party': 'Новая вечеринка',
  'Party': 'Вечеринка',
  'Party name': 'Название вечеринки',
  'Who can come': 'Кто может прийти',
  'Public': 'Открытая',
  'Anyone can come': 'Может прийти любой',
  'Only this planet’s members': 'Только участники планеты',
  'Invite only': 'По приглашению',
  'Only people with your link': 'Только по твоей ссылке',
  'Activities': 'Активности',
  'Plane Targets': 'Мишени для самолётиков',
  'Daily board of plane throws': 'Дневной рейтинг бросков',
  'Prize for the top players (optional)': 'Приз лучшим игрокам (необязательно)',
  'Open party': 'Открыть вечеринку',
  'End party': 'Завершить вечеринку',
  'Go': 'Идти',
  'Join': 'Вступить',
  'Joined': 'Ты здесь',
  'Edit': 'Изменить',
  'Channel': 'Канал',
  'Leave': 'Уйти',
  'Party is open': 'Вечеринка открыта',
  'Planet deleted': 'Планета удалена',
  'Party ended': 'Вечеринка завершена',
  'Join the planet to chat': 'Вступи в планету, чтобы общаться',
  'Members only: join the planet first': 'Только для участников: сначала вступи в планету',
  'That party is for its planet members': 'Эта вечеринка только для участников планеты',
  'That party needs an invite link': 'На эту вечеринку нужна ссылка-приглашение',
  'That party has ended': 'Эта вечеринка закончилась',
  'No planet yet': 'Пока нет планеты',
  'Join a planet to chat with its people.': 'Вступи в планету, чтобы общаться с её людьми.',
  'Browse planets': 'Смотреть планеты',
  'Could not use that picture': 'Не удалось использовать эту картинку',
  'No throws yet. Stand behind the white line and throw.': 'Бросков пока нет. Встань за белую линию и бросай.',
  'You': 'Ты',
  'Invite': 'Пригласить',
  // circles v3 / rooms v3
  'Crews of Telegram channels': 'Компании Telegram-каналов',
  'Start one': 'Создать',
  'Yours': 'Твой',
  'No Circles yet. Own a Telegram channel? Start the first crew: members get a shared chat here.': 'Кругов пока нет. Есть Telegram-канал? Создай первый: у участников будет общий чат.',
  'Join crew': 'Вступить',
  'Copy link': 'Скопировать ссылку',
  'Crew': 'Участники',
  'Events': 'События',
  'Soon: host dance parties and plane contests here.': 'Скоро: вечеринки и конкурсы самолётиков здесь.',
  'Parties and contests by the owner, soon.': 'Скоро вечеринки и конкурсы от владельца.',
  'No members yet.': 'Пока нет участников.',
  'Pick a door, tear the stub': 'Выбери дверь и заходи',
  'Now in': 'Ты здесь',
  'here': 'здесь',
  'in': 'внутри',
  "You're here": 'Ты тут',
  'Just dancing': 'Просто танцы',
  'today': 'сегодня',
  'No points yet. Throw paper planes from the white line at the back onto the glowing cells.': 'Очков пока нет. Бросай самолётики из-за белой линии сзади на светящиеся клетки.',
  'Mine': 'Мои',
  'Pick activities, set a prize, share the link': 'Выбери активности, приз и поделись ссылкой',
  'Nobody is out tonight. Open your own room in Mine.': 'Сегодня пусто. Открой свою комнату во вкладке «Мои».',
  // enter / system
  'TAP TO CONTINUE': 'НАЖМИ, ЧТОБЫ ВОЙТИ',
  'Enter the club': 'Войти в клуб', 'The dance club inside Telegram': 'Танцевальный клуб в Telegram', 'Live DJ': 'Живой диджей', 'Dance together': 'Танцуй вместе', 'Play games': 'Играй в игры',
  'Turn your phone sideways': 'Поверни телефон боком',
  'Zuvo plays in landscape': 'Zuvo работает в горизонтальном режиме',
  'Reconnecting…': 'Переподключение…',
  'Sending…': 'Отправка…',
  'Loading…': 'Загрузка…',
  'Please update Telegram to the latest version to enter the club.': 'Обнови Telegram до последней версии, чтобы войти в клуб.',
  'Please open Zuvo from Telegram.': 'Открой Zuvo из Telegram.',
  'Could not reach the club. Try again.': 'Не удалось подключиться к клубу. Попробуй ещё раз.',
  'Try again': 'Попробуй ещё раз',
  'Could not load': 'Не удалось загрузить',
  'Could not save': 'Не удалось сохранить',
  'Saved': 'Сохранено',
  'Saved ✨': 'Сохранено ✨',
  'Close': 'Закрыть',
  'Back': 'Назад',
  'Cancel': 'Отмена',
  'Save': 'Сохранить',
  'More info': 'Подробнее',
  'Refresh': 'Обновить',
  'Clear': 'Очистить',
  'Send': 'Отправить',
  'Link copied': 'Ссылка скопирована',
  'Link copied 📋': 'Ссылка скопирована 📋',
  'More soon': 'Скоро больше',
  'Nothing here yet': 'Здесь пока пусто',

  // HUD
  'Shop': 'Магазин',
  'Wardrobe': 'Гардероб',
  'Circles': 'Круги',
  'Settings': 'Настройки',
  'Sound': 'Звук',
  'Chat': 'Чат',
  'Camera view': 'Камера',
  'Dance moves': 'Танцы',
  'Your Stars and Coins: open the shop': 'Твои Звёзды и Монеты: открыть магазин',
  'Throw a paper plane: hold to charge, let go to throw': 'Бумажный самолётик: удерживай, чтобы зарядить, отпусти, чтобы бросить',
  'Join show': 'В шоу',
  'Leave the game? Tap again': 'Выйти из игры? Нажмите ещё раз',
  'Table is full, try again later': 'Стол занят, попробуйте позже',
  'Waiting for one more player': 'Ждём ещё одного игрока',
  'Invite sent 🎲': 'Приглашение отправлено 🎲',
  'Could not send it': 'Не удалось отправить',
  'wants to play Snakes & Ladders': 'хочет сыграть в «Змеи и лестницы»',
  'Play Snakes & Ladders': 'Играть в «Змеи и лестницы»',
  "Couldn't load the party.": 'Не удалось загрузить вечеринку.',
  'Teleport': 'Телепорт',
  'Swipe · tap a place to go': 'Листай · нажми, куда отправиться',
  'Club': 'Клуб',
  'Farm': 'Ферма',
  'Your own land': 'Твоя земля',
  'Coming soon': 'Скоро',
  "You're here": 'Ты здесь',
  'Plant': 'Посадить',
  'Harvest': 'Собрать',
  'Harvest all': 'Собрать всё',
  'Buy land': 'Купить землю',
  'Warehouse': 'Склад',
  'Market': 'Рынок',
  'Plant seeds': 'Посадить семена',
  'Pick what to grow here': 'Выбери, что вырастить',
  'Sell crops': 'Продать урожай',
  'Buy seeds': 'Купить семена',
  'Crops': 'Урожай',
  'Seed bag': 'Семена',
  'Buy more land': 'Купить ещё землю',
  'Get seeds': 'Семена', 'Plant all': 'Посадить всё', 'Your farm!': 'Твоя ферма!', 'Grow crops, sell them, fill orders, level up': 'Выращивай, продавай, выполняй заказы, расти в уровне',
  'Plant seeds in your field': 'Посади семена на грядке', 'Harvest when it’s ripe': 'Собери урожай, когда созреет', 'Sell your crops at the Market': 'Продай урожай на рынке',
  'Fill an order on the Board': 'Выполни заказ на доске', 'Buy new seeds at the Market': 'Купи новые семена на рынке',
  'Barn': 'Амбар', 'Orders': 'Заказы', '💰 Sell': '💰 Продать', '🌱 Seeds': '🌱 Семена', 'Sell all': 'Продать всё', 'Seeds': 'Семена', 'New order soon': 'Скоро новый заказ',
  'Need more': 'Не хватает', '🚚 Deliver': '🚚 Отправить', 'Skip?': 'Пропустить?', 'Max level': 'Макс. уровень', '🧺 Sell': '🧺 Продать', 'Nothing to sell yet': 'Пока нечего продать',
  '🌾 Harvest to fill your barn': '🌾 Собери урожай — он попадёт в амбар', 'New plot': 'Новая грядка', 'Buy': 'Купить', '⚡ Finish now': '⚡ Готово сейчас', 'Delivered!': 'Доставлено!',
  'Bigger barn!': 'Амбар больше!', 'New plot!': 'Новая грядка!', 'Farmer!': 'Фермер!', 'You know the basics. Grow rarer crops to earn more.': 'Основы освоены. Выращивай редкие культуры, чтобы зарабатывать больше.',
  'A rare find!': 'Редкая находка!', 'New seeds unlocked': 'Открыты новые семена', 'Keep growing!': 'Расти дальше!', 'GOLDEN!': 'ЗОЛОТОЙ!', 'RAINBOW!': 'РАДУЖНЫЙ!', '⬆ +30 space': '⬆ +30 места', 'Sold out': 'Распродано',
  'Feed your chickens wheat': 'Покорми кур пшеницей', 'Collect': 'Собрать', 'Feed': 'Покормить', 'Pen full': 'Загон полон', 'Chicken': 'Курица', 'Cow': 'Корова', 'Sheep': 'Овца', 'Pig': 'Свинья', 'Egg': 'Яйцо', 'Milk': 'Молоко', 'Wool': 'Шерсть', 'Truffle': 'Трюфель',
  'Wheat': 'Пшеница', 'Carrot': 'Морковь', 'Corn': 'Кукуруза', 'Tomato': 'Помидор', 'Strawberry': 'Клубника', 'Pumpkin': 'Тыква', 'Sunflower': 'Подсолнух', 'Frost Berry': 'Ледяная ягода', 'Star Fruit': 'Звёздный плод', 'Moonflower': 'Лунный цветок',
  'Grab': 'Взять',
  'Grab snowballs': 'Взять снежки',
  'Grab snow at the snow patch ❄️': 'Возьми снег на снежной поляне ❄️',
  'Frozen! ❄️ 5 s': 'Заморожен! ❄️ 5 с',
  'Throw a snowball': 'Бросить снежок',
  'Throw a snowball (grab snow at the snow patch)': 'Бросить снежок (снег — на снежной поляне)',
  'Free seat': 'Свободно',
  'Tap to join': 'Нажми, чтобы сесть', 'Waiting…': 'Ждём…', 'for a rival': 'соперника', 'Square': 'Клетка', 'Start': 'Старт', 'Grab a seat': 'Займи место', 'Tap the free seat to play': 'Нажми на свободное место', 'Watch, or try again after it': 'Смотри или попробуй позже', 'Waiting for a rival': 'Ждём соперника', 'Anyone in the club can join': 'Любой в клубе может сесть', 'Get ready!': 'Приготовься!', 'Tap the dice!': 'Бросай кубик!', 'Your turn': 'Твой ход', 'You win!': 'Ты победил!', 'wins!': 'победил!', 'Rematch in': 'Реванш через',
  'Join game': 'Играть', 'Start game': 'Начать', 'Roll': 'Бросить', 'Wait for your turn': 'Ждите хода', 'Watching': 'Смотрите', 'Game over': 'Игра окончена', 'Table is full': 'Стол занят',
  'Join the next game': 'Присоединяйтесь к следующей игре',
  'Waiting for players…': 'Ждём игроков…',
  'Starts in': 'Старт через',
  'Your turn!': 'Ваш ход!',
  'is rolling': 'бросает',
  'New game in': 'Новая игра через',
  'left the game': 'вышел из игры',
  'Invite to play': 'Позвать играть',
  'A game is on. Watch, or try again after it': 'Идёт игра. Смотрите или зайдите после неё',
  'Invite sent. Give them a minute': 'Приглашение отправлено. Подождите минуту',
  'Club': 'Клуб',
  'Controls & graphics': 'Управление и графика',
  'About': 'О себе',
  'Stats': 'Статистика',
  'Incoming': 'Входящие',
  'Play': 'Играть',
  'Walk': 'Ходьба', 'Be the first: make one for your Telegram channel.': 'Будь первым: создай круг для своего Telegram-канала.', 'Tap any dancer in the club, or a name in the chat, to see their profile and add them.': 'Нажми на любого танцора в клубе или на имя в чате, чтобы открыть профиль и добавить в друзья.', 'Look sensitivity': 'Чувствительность', 'Graphics': 'Графика', 'Low': 'Низкая', 'Medium': 'Средняя', 'High': 'Высокая', 'Mouse / Q E': 'Мышь / Q E', 'Right drag': 'Правая кнопка', 'See your character': 'Осмотреть персонажа', 'Jump': 'Прыжок', 'Jump (hold)': 'Прыжок (удерживать)', 'Look around': 'Осмотреться', 'Paper plane (hold)': 'Самолётик (удерживать)',
  'Join · exit · sit': 'В шоу · выйти · сесть', 'Dance moves': 'Движения',
  'Shop · wardrobe · circles · friends': 'Магазин · гардероб · круги · друзья', 'Camera · sound': 'Камера · звук',
  'Show / hide keys': 'Показать / скрыть клавиши',
  'Join the show': 'Присоединиться к шоу',
  'Exit': 'Выйти',
  'Leave the show': 'Выйти из шоу',
  'Sit': 'Сесть',
  'Sit down': 'Сесть',
  'Stand': 'Встать',
  'Stand up': 'Встать',
  'pts': 'очк.',
  'Auto camera (follows the music)': 'Авто-камера (под музыку)',
  'Stage view': 'Вид на сцену',
  'Close-up': 'Крупный план',
  'View from above': 'Вид сверху',
  "You're in the show! Pick a move →": 'Ты в шоу! Выбери движение →',
  'All moves': 'Все движения',
  'All dance moves': 'Все танцевальные движения',
  'Tap a move to dance it. It also goes into your quick bar at the bottom.': 'Нажми на движение, чтобы станцевать его. Оно также попадёт в быструю панель внизу.',
  '🎵 Auto-dance: OFF': '🎵 Авто-танец: ВЫКЛ',
  '🎵 Auto-dance: ON': '🎵 Авто-танец: ВКЛ',
  'Auto-dance on: moves follow the music 🎵': 'Авто-танец включён: движения под музыку 🎵',
  'Auto-dance off': 'Авто-танец выключен',

  // dance moves
  'Bounce': 'Прыжки', 'Hands up': 'Руки вверх', 'Sway': 'Качание', 'Jump': 'Прыжок', 'Pump': 'Кулак вверх',
  'Spin': 'Кружение', 'Shuffle': 'Шаффл', 'Wave': 'Волна', 'Disco Point': 'Диско', 'Hustle': 'Хастл', 'Bump': 'Бамп',
  'Twist': 'Твист', 'Step Clap': 'Шаг-хлопок', 'Robot': 'Робот', 'Floss': 'Флосс', 'Charleston': 'Чарльстон',
  'Cabbage Patch': 'Кэббидж', 'Sprinkler': 'Спринклер',

  // settings
  'Music': 'Музыка',
  'Sound effects': 'Звуковые эффекты',
  'Screen shake': 'Тряска экрана',
  'Names': 'Имена',
  'Bot dancers': 'Боты-танцоры',
  'High quality': 'Высокое качество',
  'Language': 'Язык',

  // shop
  'For you': 'Для тебя',
  'Characters': 'Персонажи',
  'Emotes': 'Эмоции',
  'Stars': 'Звёзды',
  'Coins': 'Монеты',
  'Premium character, yours forever': 'Премиум-персонаж, навсегда твой',
  'Top up your balance, 1 Telegram Star = 1 Star': 'Пополни баланс: 1 Telegram Star = 1 Звезда',
  'Top up Stars': 'Пополнить Звёзды',
  'Daily pick': 'Выбор дня',
  'Stars top-up': 'Пополнение Звёзд',
  'Character': 'Персонаж',
  'Emote': 'Эмоция',
  'Play it from the emote button in the show': 'Включай её кнопкой эмоций в шоу',
  'Yours forever': 'Навсегда твоё',
  'Paid': 'Оплачено',
  'Owned': 'Есть',
  'Wear': 'Надеть',
  'Wearing': 'Надето',
  'Could not buy that': 'Не удалось купить',
  'Stars are topped up inside Telegram ⭐': 'Звёзды пополняются в Telegram ⭐',
  'Payment failed': 'Оплата не прошла',
  'Paid. Your Stars will appear in a moment.': 'Оплачено. Звёзды появятся через мгновение.',
  'Could not open the payment': 'Не удалось открыть оплату',
  'Unlock that item in the shop first 🛍️': 'Сначала открой этот предмет в магазине 🛍️',

  // wardrobe
  'Gifts': 'Подарки',
  'Random look': 'Случайный образ',
  'Loading your Telegram gifts…': 'Загружаем твои подарки Telegram…',
  'Looking good ✨': 'Отлично выглядишь ✨',
  'Back to your pixel character': 'Снова твой пиксельный персонаж',
  "Couldn't verify that gift on your profile": 'Не удалось найти этот подарок в твоём профиле',
  'My Gifts': 'Мои подарки',

  // friends / profile
  'Friends': 'Друзья',
  'No friends yet': 'Пока нет друзей',
  'Tap any dancer in the club, or a name in the chat, to see their profile and add them.': 'Нажми на любого танцора в клубе или на имя в чате, чтобы открыть профиль и добавить в друзья.',
  'Wants to be friends': 'Хочет дружить',
  'Accept': 'Принять',
  'Decline': 'Отклонить',
  'No requests': 'Нет заявок',
  'Sent': 'Отправлено',
  'Requests': 'Заявки',
  'Search @username': 'Поиск @username',
  'New friend!': 'Новый друг!',
  'Type at least 2 letters': 'Введи хотя бы 2 буквы',
  'No players found': 'Игроки не найдены',
  'Search finds players by their Telegram @username once they have opened the club.': 'Поиск находит игроков по их @username в Telegram, если они уже заходили в клуб.',
  'Could not load the profile': 'Не удалось загрузить профиль',
  'Edit bio': 'Изменить био',
  'Add friend': 'Добавить в друзья',
  'Requested': 'Заявка отправлена',
  'Join them': 'К ним',
  'Online': 'В сети',
  'Offline': 'Не в сети',
  'Your vibe, your channel…': 'Твой вайб, твой канал…',
  'No bio yet': 'Пока без био',
  'Points': 'Очки',
  'Rooms': 'Комнаты',

  // circles
  'Your Circle': 'Твой Круг',
  'Create a Circle': 'Создать Круг',
  'For your Telegram channel': 'Для твоего Telegram-канала',
  'Popular': 'Популярные',
  'No Circles yet': 'Пока нет Кругов',
  'More': 'Ещё',
  'Creator rooms and plane contests': 'Комнаты авторов и конкурсы самолётиков',
  'Circles are hangouts for a Telegram channel: members, a shared chat and soon events by the channel owner.': 'Круги — это тусовки Telegram-каналов: участники, общий чат и скоро события от владельца канала.',
  'Could not load Circles': 'Не удалось загрузить Круги',
  'Owner': 'Владелец',
  'Link': 'Ссылка',
  'No members yet': 'Пока нет участников',
  'Events are coming': 'Скоро события',
  'Soon you can host dance parties, plane contests and drops for your members here.': 'Скоро здесь можно будет устраивать танцевальные вечеринки, конкурсы самолётиков и раздачи для участников.',
  'The owner will host parties and contests for members here.': 'Владелец будет устраивать здесь вечеринки и конкурсы для участников.',
  'Delete Circle': 'Удалить Круг',
  'Circle deleted': 'Круг удалён',
  'Join this Circle? You will leave your current one.': 'Вступить в этот Круг? Ты выйдешь из текущего.',
  'New Circle': 'Новый Круг',
  'Private channel': 'Закрытый канал',
  'Could not create it': 'Не удалось создать',
  'Add the bot to your channel': 'Добавь бота в свой канал',
  'Pick your channel': 'Выбери канал',
  "Its name and picture become your Circle's. Not listed? Tap refresh or type its @name.": 'Его название и фото станут названием и фото Круга. Нет в списке? Нажми «обновить» или введи его @имя.',

  // chat
  'Circle': 'Круг',
  'World': 'Мир',
  'Message': 'Сообщение',
  'Message everyone here': 'Написать всем здесь',
  'Say hi to the club 👋': 'Поздоровайся с клубом 👋',
  'No Circle yet': 'Ты пока не в Круге',
  'Join a Circle (or make one for your channel) to get a chat with its people.': 'Вступи в Круг (или создай его для своего канала), чтобы общаться с его участниками.',
  'Browse Circles': 'Смотреть Круги',
  'No messages yet. Start the conversation!': 'Сообщений пока нет. Начни разговор!',
  'Easy there, one message every 1.5 seconds': 'Не так быстро: одно сообщение раз в 1,5 секунды',
  'Easy there, one message every 1.5 seconds 🙂': 'Не так быстро: одно сообщение раз в 1,5 секунды 🙂',
  'Message not sent, connection problem': 'Сообщение не отправлено, проблема со связью',

  // rooms
  'Invite link not ready, try again': 'Ссылка-приглашение ещё не готова, попробуй снова',
  'No activities': 'Нет активностей',
  'Edit room': 'Изменить комнату',
  'New room': 'Новая комната',
  'Room name': 'Название комнаты',
  'More activities and bigger room levels are coming.': 'Скоро будет больше активностей и уровней комнат.',
  'Prize for the top players': 'Приз лучшим игрокам',
  'Create room': 'Создать комнату',
  'All activity slots are used': 'Все слоты активностей заняты',
  'Paper Plane Targets': 'Мишени для самолётиков',
  'Glowing cells on the floor worth 10–100 points. Land your paper planes in them; the best score today tops the room board.': 'Светящиеся клетки на полу на 10–100 очков. Сажай в них самолётики: лучший результат дня возглавит таблицу комнаты.',

  // shop extras / items / rarity
  'Pay': 'Оплатить',
  'Buy': 'Купить',
  'Top up': 'Пополнить',
  'New in': 'Новое через',
  'Love Burst': 'Взрыв любви',
  'Fire Hype': 'Огненный хайп',
  'A burst over your head, any time': 'Эффект над головой, когда захочешь',
  'LEGENDARY': 'ЛЕГЕНДАРНЫЙ', 'EPIC': 'ЭПИЧЕСКИЙ', 'LIMITED': 'ЛИМИТ', 'RARE': 'РЕДКИЙ', 'UNCOMMON': 'НЕОБЫЧНЫЙ', 'GIFT': 'ПОДАРОК',
  'Inventory': 'Гардероб',
};

// strings with numbers / names: [pattern, replacement]
const RU_PATTERNS = [
  [/^(\d+) members?$/, '$1 участн.'],
  [/^(\d+) here$/, '$1 здесь'],
  [/^(\d+) throws$/, '$1 бросков'],
  [/^on (.+)$/, 'на планете $1'],
  [/^Welcome to (.+)!$/, 'Добро пожаловать на $1!'],
  [/^(.+) is live!$/, '$1 готова!'],
  [/^(\d+) crews? in the club$/, '$1 в клубе'],
  [/^by (.+) · level (\d+)$/, 'от $1 · уровень $2'],
  [/^Zuvo · level (\d+)$/, 'Zuvo · уровень $1'],
  [/^by (.+) · plane contest$/, 'от $1 · самолётики'],
  [/^by (.+)$/, 'от $1'],
  [/^(.+)'s prize:$/, 'Приз от $1:'],
  [/^Lv (\d+)$/, 'Ур. $1'],
  [/^(\d+)h (\d+)m$/, '$1ч $2м'],
  [/^(\d+)m (\d+)s$/, '$1м $2с'],
  [/^(\d+) online$/, '$1 в сети'],
  [/^Tap again to buy (.+)$/, 'Нажми ещё раз, чтобы купить $1'],
  [/^From your balance · (.+) Stars$/, 'С баланса · $1 Звёзд'],
  [/^(?:Balance (.+) is short, paid|Paid) with Telegram Stars(?: · test bot charges ⭐(\d+))?$/,
    (m, bal, test) => (bal ? `Баланса ${bal} не хватает, оплата` : 'Оплата') + ' через Telegram Stars' + (test ? ` · тестовый бот спишет ⭐${test}` : '')],
  [/^([\d,\s ]+) Stars$/, '$1 Звёзд'],
  [/^(\S+) character$/, 'Персонаж $1'],
  [/^Buy (.+)$/, 'Купить $1'],
  [/^Pay (.+)$/, 'Оплатить $1'],
  [/^Adding (\d+) Stars…$/, 'Добавляем $1 Звёзд…'],
  [/^\+(\d+) Stars ⭐$/, '+$1 Звёзд ⭐'],
  [/^Unlocking (.+)…$/, 'Открываем $1…'],
  [/^Paid\. (.+) will unlock in a moment\.$/, 'Оплачено. $1 откроется через мгновение.'],
  [/^Wearing (.+)$/, 'Надето: $1'],
  [/^Colour (\d+)$/, 'Цвет $1'],
  [/^Unfriend (.+)\?$/, 'Удалить $1 из друзей?'],
  [/^Request sent to (.+)$/, 'Заявка отправлена: $1'],
  [/^You and (.+) are friends!$/, 'Вы с $1 теперь друзья!'],
  [/^You left (.+)$/, 'Ты вышел(а) из $1'],
  [/^Leave (.+)\?$/, 'Выйти из $1?'],
  [/^Delete (.+)\? Members and its chat are removed\.$/, 'Удалить $1? Участники и чат будут удалены.'],
  [/^Message (.+)$/, 'Написать в $1'],
  [/^New in (.+)$/, 'Новое: $1'],
  [/^(\d+) here · level (\d+)$/, '$1 здесь · уровень $2'],
  [/^Your profile, level (\d+), (.+) of (.+) XP$/, 'Твой профиль, уровень $1, $2 из $3 XP'],
];

const DICTS = { ru: { words: RU, patterns: RU_PATTERNS } };

let lang = 'en';
export const getLang = () => lang;

export function t(s) {
  const D = DICTS[lang];
  if (!D || typeof s !== 'string') return s;
  const k = s.trim();
  if (!k) return s;
  const hit = D.words[k];
  if (hit !== undefined) return s.replace(k, hit);
  if (!/[A-Za-z]/.test(k)) return s;
  for (const [re, rep] of D.patterns) if (re.test(k)) return s.replace(k, k.replace(re, rep));
  return s;
}

export function setLang(id) {
  if (!LANGS.some((l) => l.id === id) || id === lang) return;
  try { localStorage.setItem(KEY, id); } catch { /* storage blocked */ }
  location.reload(); // every panel rebuilds in the new language
}

const ATTRS = ['aria-label', 'placeholder', 'title', 'data-tip'];
const skip = (el) => !el || (el.closest && el.closest('[data-noi18n], script, style, svg'));

function fixText(n) {
  const v = n.nodeValue;
  if (!v || v.length > 400 || skip(n.parentElement)) return;
  const out = t(v);
  if (out !== v) n.nodeValue = out;
}
function fixAttrs(el) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const out = t(v); if (out !== v) el.setAttribute(a, out); }
  }
}
function fixTree(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1) return;
  fixAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
}

function detect(tg) {
  try { const s = localStorage.getItem(KEY); if (s && LANGS.some((l) => l.id === s)) return s; } catch { /* storage blocked */ }
  const code = ((tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || 'en').toLowerCase();
  // Russian for Russian speakers and neighbours who usually read it
  return /^(ru|uk|be|kk|ky|uz|tg|hy|az)/.test(code) ? 'ru' : 'en';
}

export function initI18n(tg) {
  lang = detect(tg);
  document.documentElement.lang = lang;
  if (!DICTS[lang]) return;
  fixTree(document.body);
  new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'characterData') fixText(r.target);
      else if (r.type === 'attributes') { const v = r.target.getAttribute(r.attributeName); if (v) { const out = t(v); if (out !== v && !skip(r.target)) r.target.setAttribute(r.attributeName, out); } }
      else for (const n of r.addedNodes) fixTree(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
