const themes = [
    'satin-gold',
    'silver-blue',
    'copper',
    'pacific-green',
    'sapphire',
    'battleship-grey',
    'cyberpunk',
    'cobalt-blue',
    'rosewood',
    'turquoise',
    'jade-green',
    'ivory-white',
    'electric-purple',
    'aquamarine',
    'grape',
    'pure-gold',
    'desert-sand',
    'english-violet',
    'platinum',
    'strawberry',
    'azure-blue',
    'malachite',
    'dark-lilac',
    'sky-blue',
    'carrot-juice',
    'mint-green',
    'steel-grey',
    'fandango',
    'lavender',
    'hunter-green',
    'coral-red',
    'navy-blue',
    'burgundy',
    'pistachio',
    'pine-green',
    'onyx-black',
    'caramel',
    'shamrock-green',
    'orange',
    'midnight-blue',
    'amber',
    'french-blue',
    'light-olive',
    'lemongrass',
    'indigo-dye',
    'chestnut',
    'khaki-green',
    'purple',
    'chocolate',
    'emerald',
    'pacific-cyan',
    'electric-indigo',
    'moonstone',
    'persimmon',
    'black',
    'raspberry',
    'mystic-pearl',
    'neon-blue',
    'roman-silver',
    'cappuccino'
];

let currentIndex = 0;
const container = document.getElementById('colorContainer');

// Устанавливаем начальную тему
container.classList.add(themes[0]);

// Автоматическая смена каждые 3 секунды
setInterval(() => {
    // Удаляем текущую тему
    container.classList.remove(themes[currentIndex]);
    
    // Переходим к следующей
    currentIndex = (currentIndex + 1) % themes.length;
    
    // Добавляем новую тему
    container.classList.add(themes[currentIndex]);
    
    console.log(`Тема изменена на: ${themes[currentIndex]}`);
}, 3000);

// Telegram WebApp инициализация
if (window.Telegram?.WebApp) {
    Telegram.WebApp.ready();
    Telegram.WebApp.expand();
}