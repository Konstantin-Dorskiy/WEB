/* =======================================================================
   ПР9-10: СЕРВЕР EXPRESS + БАЗА ДАННЫХ SQLITE (blog.db, таблица posts)
   ======================================================================= */

const express = require('express');
const sqlite3 = require('sqlite3').verbose(); // Подключаем драйвер SQLite

const app = express();
const PORT = 3000;

// Разбираем тело запроса в формате JSON (нужно для POST/PATCH)
app.use(express.json());

// Раздаём статические файлы фронтенда из папки 'public'
app.use(express.static('public'));

// 1. Подключаемся к файлу базы данных.
//    Если blog.db нет — Node.js создаст его автоматически.
const db = new sqlite3.Database('./blog.db', (err) => {
    if (err) {
        console.error('❌ Ошибка подключения к базе данных:', err.message);
    } else {
        console.log('✅ Успешное подключение к базе данных SQLite (blog.db).');
    }
});

// 2. Проектирование таблицы и начальное наполнение.
//    Метод serialize() гарантирует, что команды к БД выполняются
//    строго по очереди (важно для CREATE → проверка → INSERT).
db.serialize(() => {
    // 2.1. Создаём таблицу posts, если её ещё нет
    db.run(`CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        date TEXT NOT NULL,
        isoDate TEXT NOT NULL,
        text TEXT NOT NULL,
        tags TEXT DEFAULT '#информатика',
        likes INTEGER DEFAULT 0
    )`);

    // 2.2. Проверяем, пустая ли таблица. Если да — добавляем стартовые статьи
    db.get('SELECT COUNT(*) AS count FROM posts', (err, row) => {
        if (row.count === 0) {
            const insert = 'INSERT INTO posts (title, date, isoDate, text, tags) VALUES (?, ?, ?, ?, ?)';
            db.run(insert, [
                'Что такое алгоритм? Примеры из жизни',
                '19 сентября 2026',
                '2026-09-19',
                'Алгоритм — это последовательность действий для достижения цели. Мы сталкиваемся с ними каждый день: рецепт бутерброда, маршрут до школы или инструкция по сборке LEGO.',
                '#алгоритм #информатика #5класс'
            ]);
            db.run(insert, [
                'Создаём первую игру в Scratch',
                '15 сентября 2026',
                '2026-09-15',
                'Сегодня на уроке мы написали наш первый алгоритм для кота из Scratch. Мы использовали блоки из раздела «Движение». Алгоритм получился простым: когда зелёный флаг нажат, двигаться 10 шагов и оттолкнуться от края.',
                '#scratch #программирование #игры'
            ]);
            console.log('✅ Стартовые статьи успешно добавлены в базу данных.');
        }
    });
});

// 3. ЭНДПОИНТЫ (маршруты REST API)

// 3.1. GET /api/posts — получить ВСЕ статьи (свежие сверху)
app.get('/api/posts', (req, res) => {
    // Сортируем по id в обратном порядке (DESC), чтобы новые были сверху
    const sql = 'SELECT * FROM posts ORDER BY id DESC';
    db.all(sql, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows); // Отправляем массив строк из БД клиенту
    });
});

// 3.2. POST /api/posts — безопасно добавить новую статью
//      Используем плейсхолдеры ? для защиты от SQL-инъекций
app.post('/api/posts', (req, res) => {
    const { title, date, isoDate, text, tags } = req.body;

    // Серверная валидация (никогда не доверяем только фронтенду)
    if (!title || !text) {
        return res.status(400).json({ error: 'Заголовок и текст статьи обязательны!' });
    }

    const sql = 'INSERT INTO posts (title, date, isoDate, text, tags) VALUES (?, ?, ?, ?, ?)';
    const params = [title, date, isoDate, text, tags || '#информатика'];

    // Используем обычную function(err), чтобы внутри был доступен this.lastID
    db.run(sql, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        // Возвращаем клиенту статус 201 (Created) и объект новой статьи с её ID из БД
        res.status(201).json({
            id: this.lastID,
            title,
            date,
            isoDate,
            text,
            tags: tags || '#информатика',
            likes: 0
        });
    });
});

// 3.3. PATCH /api/posts/:id/like — увеличить счётчик лайков (задание повышенной сложности)
//      Демонстрирует оператор UPDATE
app.patch('/api/posts/:id/like', (req, res) => {
    const postId = req.params.id; // Получаем ID статьи из адресной строки
    const sql = 'UPDATE posts SET likes = likes + 1 WHERE id = ?';

    db.run(sql, [postId], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Лайк засчитан', changes: this.changes });
    });
});

// 4. Запуск сервера
app.listen(PORT, () => {
    console.log(`🚀 Сервер и API запущены: http://localhost:${PORT}`);
});