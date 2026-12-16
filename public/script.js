/* =======================================================================
   ПР9: АСИНХРОННЫЙ ФРОНТЕНД (Fetch API) + ПОЛНЫЙ ЦИКЛ ДАННЫХ
   ======================================================================= */

// Глобальный массив, в котором хранятся статьи, полученные с сервера.
// Нужен для работы живого поиска без повторных запросов к БД.
let allArticles = [];

// Ссылки на элементы DOM
const postsContainer = document.getElementById('postsContainer');
const addForm = document.getElementById('addArticleForm');
const postTitleInput = document.getElementById('postTitle');
const postTextInput = document.getElementById('postText');
const postTagsInput = document.getElementById('postTags');
const searchInput = document.getElementById('searchInput');
const themeButton = document.getElementById('themeBtn');


/* =======================================================================
   ЭТАП 2. ЗАГРУЗКА СТАТЕЙ ИЗ SQLITE ПРИ ОТКРЫТИИ САЙТА
   ======================================================================= */

// Асинхронная функция — обращаемся к бэкенду через GET-запрос
async function loadArticlesFromServer() {
    try {
        // 1. Отправляем GET-запрос на наш API-эндпоинт
        const response = await fetch('/api/posts');

        // 2. Превращаем полученный JSON-ответ в обычный массив объектов JS
        allArticles = await response.json();

        // 3. Отрисовываем статьи на странице (функция из ПР5)
        renderArticles(allArticles);
    } catch (error) {
        console.error('Не удалось загрузить статьи с сервера:', error);
        postsContainer.innerHTML = '<p class="no-results">Ошибка соединения с сервером. Попробуйте позже.</p>';
    }
}


/* =======================================================================
   ЭТАП 2. ОТРИСОВКА СТАТЕЙ (с учётом likes из БД)
   ======================================================================= */
function renderArticles(articlesArray) {
    postsContainer.innerHTML = '';

    if (articlesArray.length === 0) {
        postsContainer.innerHTML = '<p class="no-results">Ничего не найдено 😢 Попробуйте другой запрос.</p>';
        return;
    }

    articlesArray.forEach(article => {
        const articleHtml = `
            <article data-id="${article.id}">
                <h3>${article.title}</h3>
                <p>Опубликовано: <time datetime="${article.isoDate}">${article.date}</time></p>
                <p class="article-text short">${article.text}</p>
                <button class="read-more-btn">Читать далее</button>
                <p>Теги: ${article.tags}</p>
                <button class="like-btn">❤ Лайк (<span class="like-count">${article.likes || 0}</span>)</button>
            </article>
        `;
        postsContainer.insertAdjacentHTML('beforeend', articleHtml);
    });

    // После рендеринга заново навешиваем обработчики на новые кнопки
    attachEventHandlers();
}


/* =======================================================================
   ЭТАП 3. ОТПРАВКА НОВОЙ СТАТЬИ ИЗ ФОРМЫ В БАЗУ ДАННЫХ (POST)
   ======================================================================= */
addForm.addEventListener('submit', async function(event) {
    event.preventDefault(); // Отменяем перезагрузку страницы

    // 1. Собираем данные из полей ввода
    const titleValue = postTitleInput.value.trim();
    const textValue = postTextInput.value.trim();
    const tagsValue = postTagsInput.value.trim() || "#информатика";

    // 2. Клиентская валидация
    if (titleValue.length < 5 || textValue.length < 10) {
        alert('Пожалуйста, заполните заголовок (от 5 симв.) и текст (от 10 симв.)!');
        return;
    }

    // 3. Формируем дату (сегодняшний день)
    const today = new Date();
    const formattedDate = today.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const isoDate = today.toISOString().split('T')[0];

    // 4. Объект для отправки на сервер
    const articleData = {
        title: titleValue,
        date: formattedDate,
        isoDate: isoDate,
        text: textValue,
        tags: tagsValue
    };

    try {
        // 5. Отправляем POST-запрос с JSON-данными в теле
        const response = await fetch('/api/posts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json' // Сообщаем серверу, что шлём JSON
            },
            body: JSON.stringify(articleData) // Превращаем JS-объект в JSON-строку
        });

        if (response.ok) {
            // 6. Получаем от сервера созданную статью (уже с присвоенным ID из БД)
            const createdArticle = await response.json();

            // 7. Добавляем её в начало локального массива и перерисовываем экран
            allArticles.unshift(createdArticle);
            renderArticles(allArticles);

            addForm.reset(); // Очищаем форму
        } else {
            alert('Ошибка при сохранении статьи на сервере.');
        }
    } catch (error) {
        console.error('Сетевая ошибка:', error);
    }
});


/* =======================================================================
   ЭТАП 2. ЖИВОЙ ПОИСК (работает по переменной allArticles)
   ======================================================================= */
searchInput.addEventListener('input', function(event) {
    const searchText = event.target.value.toLowerCase().trim();

    const filteredArticles = allArticles.filter(article => {
        const inTitle = article.title.toLowerCase().includes(searchText);
        const inText = article.text.toLowerCase().includes(searchText);
        const inTags = article.tags.toLowerCase().includes(searchText);
        return inTitle || inText || inTags;
    });

    renderArticles(filteredArticles);
});


/* =======================================================================
   ЭТАП 3. ОБРАБОТЧИКИ КНОПОК (лайки теперь уходят на сервер через PATCH)
   ======================================================================= */
function attachEventHandlers() {
    // --- Кнопки "Читать далее" (сворачивание текста) ---
    const readMoreButtons = document.querySelectorAll('.read-more-btn');
    readMoreButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            const textBlock = btn.previousElementSibling;
            textBlock.classList.toggle('short');
            btn.textContent = textBlock.classList.contains('short') ? 'Читать далее' : 'Свернуть';
        });
    });

    // --- Кнопки "Лайк" (отправка PATCH-запроса на сервер!) ---
    const likeButtons = document.querySelectorAll('.like-btn');
    likeButtons.forEach(button => {
        button.addEventListener('click', async function() {
            // Находим родительскую статью и её ID из атрибута data-id
            const articleEl = button.closest('article');
            const articleId = articleEl.getAttribute('data-id');
            const countSpan = button.querySelector('.like-count');

            // Отправляем PATCH-запрос на сервер для увеличения лайка в БД
            try {
                const response = await fetch(`/api/posts/${articleId}/like`, {
                    method: 'PATCH'
                });
                const data = await response.json();

                if (response.ok) {
                    // Обновляем счётчик в интерфейсе
                    countSpan.textContent = parseInt(countSpan.textContent) + 1;
                    button.style.backgroundColor = '#e74c3c';
                    button.style.color = 'white';
                    button.style.borderColor = '#e74c3c';
                } else {
                    console.error('Ошибка сервера:', data);
                }
            } catch (error) {
                console.error('Сетевая ошибка:', error);
            }
        });
    });
}


/* =======================================================================
   ПЕРЕКЛЮЧАТЕЛЬ ТЕМ (ПР4)
   ======================================================================= */
themeButton.addEventListener('click', function() {
    document.body.classList.toggle('dark-theme');
    themeButton.textContent = document.body.classList.contains('dark-theme') ? '☀ Светлая тема' : '🌙 Тёмная тема';
});


/* =======================================================================
   ЗАПУСК: грузим статьи сразу при открытии страницы
   ======================================================================= */
loadArticlesFromServer();