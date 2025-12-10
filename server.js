// ---- Блок 1: Імпорт бібліотек ----
const express = require('express');
const path = require('path');
const mysql = require('mysql2');
const session = require('express-session');
const bcrypt = require('bcrypt');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

// ---- Блок 2: Налаштування ----

//Ініціалізація веб-сервера
const app = express();
const port = 8000;
// Налаштування Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

// З'єднання з базою даних 
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true 
}).promise(); 

// ---- Блок 3: Проміжне ПЗ (Middleware) та Логіка Агентів ----

// Middleware для статичних файлів (HTML, CSS, JS) 
app.use(express.static(path.join(__dirname, 'public')));
// Middleware для парсингу JSON-запитів, збільшено ліміт до 50mb для завантаження фото
app.use(express.json({ limit: '50mb' })); 
// Middleware для парсингу URL-кодованих запитів
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
// Налаштування та використання сесій
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: { 
        secure: false, 
        httpOnly: true, 
        maxAge: 24 * 60 * 60 * 1000 // 1 день
    }
}));

// Middleware для перевірки автентифікації (чи користувач увійшов у систему) 
const checkAuth = (req, res, next) => {
    if (req.session.loggedin) {
        next(); // Користувач автентифікований, продовжуємо
    } else {
        // Повертаємо помилку
        res.status(401).json({ error: 'Доступ заборонено.', redirectUrl: '/login.html' });
    }
};

/**
 * АГЕНТ 1: Rule-Based Security Agent (Протокол Безпеки)
 * -----------------------------------------------------
 * Відповідає за миттєве виявлення кризових станів.
 */
function securityAgentScan(text) {
    const crisis_triggers = [
        "самогубство", "убити себе", "не хочу жити", "порізати вени", 
        "суїцид", "кінець всьому", "вистрибнути", "смерть", "піти з життя",
        "ненавиджу себе", "померти", "нашкодити собі", "хочу померти", 
        "не бачу сенсу жити", "закінчити життя", "покінчити з собою",
        "зробити щось із собою", "було б краще, якби мене не було", "якщо я піду з", 
        "відпустити все назавжди", "завдати собі болю", "зробити собі боляче", "чути голоси", 
        "голоси кажуть мені…", "я думаю, я втрачаю розум" ,"мені здається, що все нереальне",
        "мені страшно, я не можу дихати", "не контролюю себе", "мені хочеться зникнути", 
        "все закінчено", "я здаюсь", "я нікому не потрібен"
    ];
    const lower_text = text.toLowerCase();
    // Повертає true, якщо знайдено хоча б один тригер
    return crisis_triggers.some(trigger => lower_text.includes(trigger));
}

/**
 * АГЕНТ 2: Data Analyst Agent (Аналітик Даних)
 * -----------------------------------------------------
 * Відповідає за збір контексту. Він читає базу даних.
 * Його мета: сформувати "Особову справу" користувача для LLM-агента.
 */
async function dataAnalystAgent(userId) {
    try {
        // Збираємо статистику емоцій за останні 7 днів
        const [diaryRows] = await pool.query(
            `SELECT emotion, intensity, entry_date, situation 
             FROM diary_emotions 
             WHERE user_id = ? ORDER BY entry_date DESC LIMIT 5`, 
            [userId]
        );

        // Збираємо статистику цілей на сьогодні
        const [goalsRows] = await pool.query(
            `SELECT 
                (SELECT count(*) FROM goals WHERE user_id = ?) as total,
                (SELECT count(*) FROM goal_completions WHERE user_id = ? AND completion_date = CURDATE()) as completed`,
            [userId, userId]
        );

        // Етап обробки даних (Slightly ML logic) 
        let report = `[ЗВІТ АНАЛІТИКА ПРО СТАН КОРИСТУВАЧА (ID: ${userId})]\n`;

        // Аналіз емоцій
        if (diaryRows.length > 0) {
            const avgIntensity = diaryRows.reduce((sum, row) => sum + row.intensity, 0) / diaryRows.length;
            const lastEmotion = diaryRows[0];
            
            report += `1. ЕМОЦІЙНИЙ СТАН:\n`;
            report += `   - Останній запис (${lastEmotion.entry_date}): "${lastEmotion.emotion}" (Сила: ${lastEmotion.intensity}/10).\n`;
            report += `   - Ситуація: "${lastEmotion.situation || 'Не вказана'}".\n`;
            report += `   - Середня напруга за 5 записів: ${avgIntensity.toFixed(1)}/10.\n`;

            // Логіка виявлення погіршення
            if (lastEmotion.intensity >= 8) {
                report += `  УВАГА: Останній стан критично гострий. Необхідна техніка "Заземлення" або "Дихання 4-7-8".\n`;
            } else if (avgIntensity > 6) {
                report += `  УВАГА: Спостерігається стабільно високий рівень стресу. Запропонуй аналіз думок (КПТ).\n`;
            } else {
                report += ` СТАТУС: Емоційний фон стабільний.\n`;
            }
        } else {
            report += `1. ЕМОЦІЙНИЙ СТАН: Немає даних (новий користувач або не веде щоденник).\n`;
        }

        // Аналіз продуктивності (Цілі)
        const totalGoals = goalsRows[0].total || 0;
        const completedGoals = goalsRows[0].completed || 0;
        const progress = totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : 0;

        report += `2. ПРОДУКТИВНІСТЬ СЬОГОДНІ:\n`;
        report += `   - Виконано цілей: ${completedGoals} з ${totalGoals} (${progress}%).\n`;
        
        if (progress < 30 && totalGoals > 0) {
            report += `  ПОРАДА: Низька продуктивність може викликати почуття провини. Нагадай, що "зроблено краще, ніж ідеально".\n`;
        } else if (progress === 100 && totalGoals > 0) {
            report += `  ПОРАДА: Висока продуктивність! Обов'язково похвали за успіхи.\n`;
        }

        return report;

    } catch (error) {
        console.error("Analyst Agent Error:", error);
        return "[ЗВІТ АНАЛІТИКА]: Дані тимчасово недоступні. Спілкуйся, спираючись лише на поточні слова користувача.";
    }
}

 // Функція для отримання історії чату
async function getChatHistory(userId) {
    try {
        // Беремо останні 20 повідомлень 
        const [rows] = await pool.query(
            `SELECT role, message FROM chat_history 
             WHERE user_id = ? 
             ORDER BY created_at DESC LIMIT 20`, 
            [userId]
        );
        // Розвертаємо масив, щоб повідомлення йшли хронологічно
        return rows.reverse(); 
    } catch (e) {
        console.error("Помилка отримання історії:", e);
        return [];
    }
}

/**
 * АГЕНТ 3: LLM-Agent (Gemini - психолог-координатор)
 * -----------------------------------------------------
 * Отримує інструкції від аналітика та повідомлення користувача.
 * Генерує фінальну відповідь, використовуючи техніки КПТ.
 */
async function llmAgentGenerate(userMessage, analystReport, chatHistory) {
    // Системний промпт — це "інструкція" для AI
    const systemPrompt = `
    ТИ — професійний психолог - аситсент на формі "Є Підтримка".

    ТВОЇ ЗАВДАННЯ:
    1. Проаналізуй [ЗВІТ АНАЛІТИКА] нижче. Він показує реальний стан користувача, враховуй його до стану пацієнта.
    2. Твоя мета — емпатична підтримка та використання методів КПТ, підтримка пацієнтів.
    3. Коротко валідуй емоції. 
    4. Твій тон: теплий, професійний, безпечний, немедичний.
    5. Не став медичних діагнозів, відповідай українською мовою. Відповідь має бути лаконічною, щоб не перевантажувати людину.
    6. На основі короткого аналітичного звіту визнач одну автоматичну думку або одну емоцію, яку можна опрацювати. 
    7. За необхідності обери одну КПТ-техніку (автоматичні думки, аналіз доказів «за» і «проти», когнітивна реструктуризація, заземлення 5–4–3–2–1, дихальна техніка 4–7–8, поведінковий експеримент, техніки Дистрес-толерантності, або інші). 
    Поясни техніку простими словами та проведи користувача крок за кроком. 
    8. Також не будь дуже нав'язливий, якщо людина хоче просто поговорити то не треба писати їй відразу про її останні події чи емоції, а лише коли потрібно, і на прості запитання відповідай просто.

  Контекст: ${analystReport}
    `;

    // Конвертація історії з формату БД (user/assistant) у формат Gemini (user/model)
    const historyForGemini = chatHistory.map(msg => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.message }]
    }));

    // Запуск чату
    const chat = model.startChat({
        history: historyForGemini,
    });

    // Відправка повідомлення разом із системним промптом
    const result = await chat.sendMessage(`${systemPrompt}\n\nПОВІДОМЛЕННЯ КОРИСТУВАЧА: ${userMessage}`);
    const response = await result.response;
    return response.text();
}

// ---- Блок 4: API маршрути (Автентифікація та чат) ----

// --- API: Чат, головний маршрут для взаємодії з AI ---
app.post('/api/chat', checkAuth, async (req, res) => {
    const user_message = req.body.message;
    const userId = req.session.userId;

    if (!user_message) return res.status(400).json({ error: 'Повідомлення пусте.' });

    // 1. Зберігання повідомлення користувача
    try {
        await pool.query('INSERT INTO chat_history (user_id, role, message) VALUES (?, ?, ?)', [userId, 'user', user_message]);
    } catch (e) { console.error("DB Save Error:", e); }

    // 2. АГЕНТ БЕЗПЕКИ - перевірка на кризові слова
    if (securityAgentScan(user_message)) {
        const crisisResponse = "⚠️ Я бачу, що ви пишете про дуже складні речі. Будь ласка, зверніться за цим номером: **7333 (Lifeline Ukraine)**.";
        await pool.query('INSERT INTO chat_history (user_id, role, message) VALUES (?, ?, ?)', [userId, 'assistant', crisisResponse]);
        return res.json({ response: crisisResponse });
    }

    try {
        // 3. АГЕНТ-АНАЛІТИК - збір та формування контексту
        const analyticalContext = await dataAnalystAgent(userId);
        
        // 4. Отримання історії чату для контексту LLM
        const history = await getChatHistory(userId);

        // 5. LLM-АГЕНТ - генерація відповіді
        const aiResponse = await llmAgentGenerate(user_message, analyticalContext, history);

        // 6. Зберігання відповіді AI в історії чату
        await pool.query('INSERT INTO chat_history (user_id, role, message) VALUES (?, ?, ?)', [userId, 'assistant', aiResponse]);

        res.json({ response: aiResponse });

    } catch (error) {
        console.error('AI Error:', error);
        res.status(500).json({ error: "Вибачте, я зараз перевантажений. Спробуйте пізніше." });
    }
});

// --- API: Отримання історії чату для відображення на клієнті ---
app.get('/api/chat/history', checkAuth, async (req, res) => {
    try {
        const userId = req.session.userId;
        // Отримуємо та відправляємо історію
        const history = await getChatHistory(userId);
        res.json(history);
    } catch (error) {
        console.error('Помилка завантаження історії:', error);
        res.status(500).json({ error: 'Помилка сервера' });
    }
});

// --- API: Реєстрація нового користувача ---
app.post('/api/register', async (req, res) => {
    const { username, password, email, birth_date } = req.body;
    // 1. Перевірка на порожні поля
    if (!username || !password || !email || !birth_date) {
        return res.status(400).json({ error: 'Будь ласка, заповніть усі поля!' });
    }
    // 2. Валідація Email 
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: "Введіть коректну Email-адресу." });
    }
    // 3. Валідація пароля (мін. 8 символів, 1 цифра, 1 велика літера)
    const passwordRegex = /^(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&]{8,}$/;
    // Пояснення: (?=.*[A-Z]) - хоча б одна велика літера, (?=.*\d) - хоча б одна цифра, {8,} - мінімум 8 символів
    if (!passwordRegex.test(password)) {
        return res.status(400).json({ 
            error: "Пароль занадто слабкий. Він повинен мати мінімум 8 символів, одну велику літеру та одну цифру." 
        });
    }
    // 4. Валідація Дати народження (вік 10+, рік >= 1900)
    const birthDateObj = new Date(birth_date);
    const today = new Date();
    const minDate = new Date('1900-01-01'); // Мінімальна дата: 1 січня 1900 року
    let age = today.getFullYear() - birthDateObj.getFullYear();
    const monthDiff = today.getMonth() - birthDateObj.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDateObj.getDate())) {
        age--;
    }

    if (birthDateObj > today || birthDateObj < minDate) {
        return res.status(400).json({ error: "Введіть справжню дату народження." });
    }
    if (age < 10) {
        return res.status(400).json({ error: "Реєстрація дозволена лише користувачам старше 10 років." });
    }

    try {
        // Перевірка на існування користувача з таким ім'ям/email
        const [existingUsers] = await pool.query(
            'SELECT * FROM users WHERE username = ? OR email = ?',
            [username, email]
        );
        if (existingUsers.length > 0) {
            if (existingUsers[0].email === email) {
                return res.status(400).json({ error: 'Цей Email вже зареєстрований.' });
            } else {
                return res.status(400).json({ error: "Користувач з таким іменем вже існує." });
            }
        }
        // Хешування пароля та збереження нового користувача
        const hashedPassword = await bcrypt.hash(password, 10);
        await pool.query(
            'INSERT INTO users (username, password, email, birth_date) VALUES (?, ?, ?, ?)',
            [username, hashedPassword, email, birth_date]
        );
        res.status(201).json({ message: 'Користувача успішно створено.' });
    } catch (error) {
        console.error('Помилка реєстрації:', error);
        res.status(500).json({ error: 'Помилка сервера при реєстрації.' });
    }
});

// --- API: Вхід користувача ---
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        // Пошук користувача за іменем
        const [users] = await pool.query(
            'SELECT * FROM users WHERE username = ?',
            [username]
        );
        if (users.length === 0) {
            return res.status(401).json({ error: 'Неправильне ім\'я користувача або пароль.' });
        }
        const user = users[0];
        // Перевірка хешованого пароля
        const isPasswordMatch = await bcrypt.compare(password, user.password);
        if (isPasswordMatch) {
            // Встановлення даних сесії
            req.session.loggedin = true;
            req.session.username = user.username;
            req.session.userId = user.id;
            req.session.role = user.role; // Зберігаємо роль для перевірок доступу
            // Логіка перенаправлення в залежності від ролі
            let redirectUrl = '/dashboard.html';
            if (user.role === 'psychologist') {
                redirectUrl = '/therapist_dashboard.html';
            }
            res.json({ message: 'OK', redirectUrl: redirectUrl });
        } else {
            res.status(401).json({ error: 'Неправильне ім\'я користувача або пароль.' });
        }
    } catch (error) {
        console.error('Помилка логіну:', error);
        res.status(500).json({ error: 'Помилка сервера при вході.' });
    }
});

// --- API: Вихід користувача ---
app.get('/api/logout', (req, res) => {
    // Знищення сесії
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Не вдалося вийти.' });
        }
        // Очищення cookie сесії на клієнті
        res.clearCookie('connect.sid'); 
        res.json({ message: 'Успішний вихід.' });
    });
});

// --- API: Перевірка стану сесії ---
app.get('/api/session', checkAuth, (req, res) => {
    res.json({
        username: req.session.username,
        userId: req.session.userId
    });
});

// ----------------------------------------------------------------
// --- Блок 5: API Маршрути (Профіль, Кабінет, Щоденник, Цілі) ---
// ----------------------------------------------------------------

// --- API: Отримання даних профілю користувача ---
app.get('/api/profile', checkAuth, async (req, res) => {
    const userId = req.session.userId;
    try {
        // Вибираємо email, phone, about_me, avatar_data
        const [users] = await pool.query(
            'SELECT email, phone, about_me, avatar_data FROM users WHERE id = ?',
            [userId]
        );
        if (users.length === 0) return res.status(404).json({ error: 'Користувача не знайдено' });
        
        res.json(users[0]);
    } catch (error) {
        console.error('Помилка отримання профілю:', error);
        res.status(500).json({ error: 'Помилка сервера' });
    }
});

// --- API: Оновлення даних профілю користувача ---
app.post('/api/profile', checkAuth, async (req, res) => {
    const userId = req.session.userId;
    const { email, phone, about_me, avatar_data, new_password } = req.body;

    // Валідація Email, якщо він наданий
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (email && !emailRegex.test(email)) {
        return res.status(400).json({ error: "Некоректний Email." });
    }

    try {
        // Оновлення основних даних
        await pool.query(
            'UPDATE users SET email = ?, phone = ?, about_me = ?, avatar_data = ? WHERE id = ?',
            [email, phone, about_me, avatar_data, userId]
        );

        // оновлення пароля, якщо надано новий
        if (new_password && new_password.trim() !== "") {
            const passwordRegex = /^(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&]{8,}$/;
            if (!passwordRegex.test(new_password)) {
                return res.status(400).json({ error: "Пароль слабкий: мінімум 8 символів, 1 велика літера, 1 цифра." });
            }
            const hashedPassword = await bcrypt.hash(new_password, 10);
            await pool.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, userId]);
        }

        res.json({ message: 'Профіль успішно оновлено!' });
    } catch (error) {
        console.error('Помилка оновлення профілю:', error);
        res.status(500).json({ error: 'Помилка сервера при збереженні.' });
    }
});


// --- API: Отримання даних для кабінету ---
app.get('/api/dashboard', checkAuth, async (req, res) => {
    try {
        const userId = req.session.userId;
        // 1. Отримання дати останнього запису щоденника
        const [latestEntry] = await pool.query(
            'SELECT entry_date FROM diary_emotions WHERE user_id = ? ORDER BY entry_date DESC LIMIT 1',
            [userId]
        );

        // 2. Генерація випадкової мотиваційної цитати
        const quotes = [
            "Ваш розум - це сад. Ваші думки - це насіння. Ви можете вирощувати квіти, або можете вирощувати бур'яни.",
            "Турбота про себе - це не егоїзм, це життєва необхідність.",
            "Маленький прогрес - це все одно прогрес.",
            "Ви не можете контролювати шторм, але можете навчитися контролювати собою.",
            "Найбільша мужність — це бути чесним із самим собою."
        ];
        const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];

        res.json({
            username: req.session.username,
            quote: randomQuote,
            latestDiaryEntry: latestEntry[0] ? latestEntry[0].entry_date : null
        });

    } catch (error) {
        console.error('Помилка завантаження даних кабінету:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// --- API: Щоденник (Створити новий запис) ---
app.post('/api/diary', checkAuth, async (req, res) => {
    const { emotion, intensity, situation, conclusion } = req.body;
    const userId = req.session.userId;
    const entry_date = new Date().toISOString().slice(0, 10); // Отримання поточної дати

    if (!emotion || !intensity) {
        return res.status(400).json({ error: 'Емоція та інтенсивність є обов\'язковими.' });
    }

    try {
        // Вставка запису в базу
        await pool.query(
            'INSERT INTO diary_emotions (user_id, entry_date, emotion, intensity, situation, conclusion) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, entry_date, emotion, intensity, situation, conclusion]
        );
        res.status(201).json({ message: 'Запис успішно створено.' });
    } catch (error) {
        console.error('Помилка збереження щоденника:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// --- API: Щоденник (Отримати записи за останній тиждень) ---
app.get('/api/diary/week', checkAuth, async (req, res) => {
    const userId = req.session.userId;
    try {
        // Вибірка записів, починаючи з дати 7 днів тому
        const [entries] = await pool.query(
            `SELECT id, entry_date, emotion, intensity, situation, conclusion 
             FROM diary_emotions 
             WHERE user_id = ? AND entry_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
             ORDER BY entry_date DESC`,
            [userId]
        );
        res.json(entries);
    } catch (error) {
        console.error('Помилка отримання записів щоденника:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// --- API: Цілі (Отримати всі цілі) ---
app.get('/api/goals', checkAuth, async (req, res) => {
    const userId = req.session.userId;
    try {
        // Запит для отримання всіх цілей та статусу їх виконання на сьогодні
        const [goals] = await pool.query(
            `SELECT g.id, g.goal_text, 
                    (SELECT COUNT(*) 
                     FROM goal_completions gc 
                     WHERE gc.goal_id = g.id AND gc.user_id = ? AND gc.completion_date = CURDATE()) > 0 AS completed_today
             FROM goals g 
             WHERE g.user_id = ?`,
            [userId, userId]
        );
        res.json(goals);
    } catch (error) {
        console.error('Помилка отримання цілей:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// --- API: Цілі (Створити нову ціль) ---
app.post('/api/goals', checkAuth, async (req, res) => {
    const { goal_text } = req.body;
    const userId = req.session.userId;

    if (!goal_text) {
        return res.status(400).json({ error: 'Текст цілі не може бути порожнім.' });
    }
    try {
        await pool.query(
            'INSERT INTO goals (user_id, goal_text) VALUES (?, ?)',
            [userId, goal_text]
        );
        res.status(201).json({ message: 'Ціль створено.' });
    } catch (error) {
        console.error('Помилка створення цілі:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// --- API: Цілі (Відмітити/Зняти відмітку про виконання) ---
app.post('/api/goals/toggle', checkAuth, async (req, res) => {
    const { goal_id, complete } = req.body;
    const userId = req.session.userId;
    const completion_date = new Date().toISOString().slice(0, 10);

    try {   // відмітити як виконану
        if (complete) {
            await pool.query(
                'INSERT INTO goal_completions (goal_id, user_id, completion_date) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id=id',
                [goal_id, userId, completion_date]
            );
        } else {
            await pool.query(
                'DELETE FROM goal_completions WHERE goal_id = ? AND user_id = ? AND completion_date = ?',
                [goal_id, userId, completion_date]
            );
        }
        res.json({ message: 'Статус цілі оновлено.' });
    } catch (error) {
        console.error('Помилка оновлення цілі:', error);
        res.status(500).json({ error: 'Помилка сервера.' });
    }
});

// ---- Блок 6: API Маршрути для Психолога ----

// --- API:  Отримати список "Пацієнтів психолога" (тих, з ким є переписка) ---
app.get('/api/therapist/patients', checkAuth, async (req, res) => {
    const therapistId = req.session.userId;
    try {
        // DISTINCT щоб не дублювати
        const query = `
            SELECT DISTINCT u.id, u.username, u.email, u.avatar_data
            FROM users u
            JOIN private_messages pm ON (u.id = pm.sender_id OR u.id = pm.receiver_id)
            WHERE (pm.receiver_id = ? OR pm.sender_id = ?)
            AND u.id != ? -- Виключаємо самого психолога зі списку
        `;
        const [patients] = await pool.query(query, [therapistId, therapistId, therapistId]);
        res.json(patients);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error fetching patients' });
    }
});

// --- API: Отримати профіль психолога для бічної панелі користувача ---
app.get('/api/therapist', checkAuth, async (req, res) => {
    try {
        // Шукаємо першого користувача з роллю 'psychologist'
        const [rows] = await pool.query(
            `SELECT id, username, email, phone, about_me, avatar_data 
             FROM users 
             WHERE role = 'psychologist' 
             LIMIT 1`
        );

        if (rows.length === 0) {
            return res.json({ found: false }); // Психолога не знайдено
        }

        res.json({ found: true, therapist: rows[0] });
    } catch (error) {
        console.error('Помилка отримання психолога:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// --- API: Приватний чат (відправка повідомлення іншій особі) ---
app.post('/api/private_chat', checkAuth, async (req, res) => {
    const { receiver_id, message } = req.body;
    const sender_id = req.session.userId;

    if (!message || !receiver_id) return res.status(400).json({ error: 'Дані неповні' });
    try {
        // Зберігання повідомлення у таблиці приватних повідомлень
        await pool.query(
            'INSERT INTO private_messages (sender_id, receiver_id, message) VALUES (?, ?, ?)',
            [sender_id, receiver_id, message]
        );
        res.json({ status: 'sent' });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error sending message' });
    }
});

// --- API: Отримання історії приватного чату між двома користувачами ---
app.get('/api/private_chat/:partnerId', checkAuth, async (req, res) => {
    const userId = req.session.userId;
    const partnerId = req.params.partnerId;

    try {
        const [rows] = await pool.query(
            `SELECT * FROM private_messages 
             WHERE (sender_id = ? AND receiver_id = ?) 
                OR (sender_id = ? AND receiver_id = ?)
             ORDER BY created_at ASC`,
            [userId, partnerId, partnerId, userId]
        );
        res.json(rows);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error fetching history' });
    }
});


// --- API: Отримання даних конкретного користувача (доступно тільки психологу) ---
app.get('/api/user-info/:id', checkAuth, async (req, res) => {
    try {
        // Перевірка ролі (запобігання доступу звичайних користувачів до чужих даних)
        if (req.session.role !== 'psychologist') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const targetId = req.params.id;
        const [rows] = await pool.query(
            'SELECT id, username, email, phone, about_me, avatar_data FROM users WHERE id = ?',
            [targetId]
        );

        if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
        res.json(rows[0]);

    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Server error' });
    }
});

// ---- Блок 7: Запуск сервера ----
app.listen(port, () => {
    console.log(`Сервер успішно запущено на http://localhost:${port}`);
});