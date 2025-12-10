// Знаходимо елементи на сторінці
const chatWindow = document.getElementById('chat-window');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const logoutButton = document.getElementById('logout-button');
const micButton = document.getElementById('mic-btn');

// Перевірка сесії при завантаженні сторінки та ініціалізація
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('/api/session');
        const data = await response.json();
        if (!response.ok) {
            // Якщо сесія закінчилась, перенаправляємо
            if (response.status === 401 && data.redirectUrl) {
                window.location.href = data.redirectUrl;
            }
            return;
        }
        loadChatHistory(); // завантаження історії чату
        loadTherapistInfo();// Завантаження профілю психолога збоку

    } catch (error) {
        console.error('Помилка перевірки сесії:', error);
        window.location.href = '/login.html';
    }
});

// функція завантаження даних психолога в сайдбар 
async function loadTherapistInfo() {
    try {
        const response = await fetch('/api/therapist');
        const data = await response.json();

        const container = document.getElementById('therapist-profile-container');
        const noMsg = document.getElementById('no-therapist-msg');

        if (data.found && data.therapist) {
            const t = data.therapist;
            
            //Заповнюємо дані
            document.getElementById('therapist-name').textContent = t.username;
            document.getElementById('therapist-desc').textContent = t.about_me || "Психолог SafeSpace";
            document.getElementById('therapist-phone').textContent = t.phone || "Не вказано";
            document.getElementById('therapist-email').textContent = t.email;

            // Фото
            const img = document.getElementById('therapist-avatar');
            const placeholder = document.getElementById('therapist-placeholder');
            if (t.avatar_data) {
                img.src = t.avatar_data;
                img.style.display = 'block';
                placeholder.style.display = 'none';
            }

            // Налаштування кнопки переходу в приватний чат
            const chatLink = document.getElementById('private-chat-link');
            // Встановлюємо посилання на нову сторінку з ID психолога
            chatLink.href = `/private_chat.html?partnerId=${t.id}`;
            container.style.display = 'block';
            noMsg.style.display = 'none';
        } else {
            // Якщо психолог не знайдений
            container.style.display = 'none';
            noMsg.style.display = 'block';
        }
    } catch (error) {
        console.error("Не вдалося завантажити дані психолога", error);
    }
}

// Функція завантаження історії чату з AI 
async function loadChatHistory() {
    try {
        // Додаємо індикатор завантаження
        const loadingMsg = appendMessage('Завантаження історії...', 'thinking');
        const response = await fetch('/api/chat/history');
        const history = await response.json();
        // Видаляємо індикатор
        loadingMsg.remove();
        // Якщо історія порожня, показуємо привітання від AI
        if (history.length === 0) {
            appendMessage("Привіт! Я AI-асистент на платформі 'Є Підтримка'. Чим можу вам допомогти сьогодні? Пам'ятайте, я не замінюю професійного психолога.", 'ai-message');
        } else {
            // Виводимо повідомлення з історії
            history.forEach(msg => {
                const className = msg.role === 'user' ? 'user-message' : 'ai-message';
                appendMessage(msg.message, className);
            });
        }
    } catch (error) {
        console.error('Помилка завантаження історії:', error);
        appendMessage("Не вдалося завантажити історію.", 'error-message');
    }
}

// --- Логіка Голосового вводу (Web Speech API) ---
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
    // Ініціалізація та налаштування розпізнавання
    const recognition = new SpeechRecognition();
    recognition.lang = 'uk-UA'; // Українська мова
    recognition.interimResults = false; 

    micButton.addEventListener('click', () => {
        if (micButton.classList.contains('recording')) {
            recognition.stop();
        } else {
            recognition.start();
        }
    });

    recognition.onstart = () => {
        micButton.classList.add('recording');
        messageInput.placeholder = "Говоріть зараз...";
    };

    recognition.onend = () => {
        micButton.classList.remove('recording');
        messageInput.placeholder = "Напишіть ваше повідомлення...";
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        messageInput.value = transcript;
        // Можна додати автоматичну відправку
    };

    recognition.onerror = (event) => {
        console.error("Помилка розпізнавання:", event.error);
        micButton.classList.remove('recording');
        messageInput.placeholder = "Помилка мікрофону.";
    };

} else {
    // Якщо браузер не підтримує API
    micButton.style.display = 'none';
    console.warn("Web Speech API не підтримується цим браузером.");
}

// Обробка кнопки Виходу 
logoutButton.addEventListener('click', async () => {
    try {
        await fetch('/api/logout');
        window.location.href = '/index.html';
    } catch (error) {
        console.error('Помилка при виході:', error);
    }
});

// Обробка відправки повідомлення в чаті до AI 
chatForm.addEventListener('submit', async (e) => {
    e.preventDefault(); 
    const userMessage = messageInput.value.trim();
    if (!userMessage) return;
    // Оптимістичний UI: відразу відображаємо повідомлення користувача
    appendMessage(userMessage, 'user-message');
    messageInput.value = ''; 
    
    // Додаємо індикатор "Друкує..."
    const thinkingIndicator = appendMessage('Друкує...', 'ai-message thinking');

    try {
        // Надсилаємо запит до AI
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: userMessage })
        });

        thinkingIndicator.remove(); // Видаляємо індикатор
        const data = await response.json();
        
        if (!response.ok) {
            // Обробка помилок
            if (response.status === 401 && data.redirectUrl) {
                window.location.href = data.redirectUrl;
            } else {
                appendMessage(`Помилка: ${data.error || 'Спробуйте пізніше.'}`, 'error-message');
            }
            return;
        }
        // Відображаємо відповідь 
        appendMessage(data.response, 'ai-message');

    } catch (error) {
        thinkingIndicator.remove();
        appendMessage('Не вдалося підключитися до сервера. Перевірте інтернет.', 'error-message');
    }
});

// Допоміжна функція для додавання повідомлень 
function appendMessage(text, className) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${className}`;
    
    const p = document.createElement('p');
    // Обробка переносів рядків для гарного відображення
    p.innerHTML = text.replace(/\n/g, '<br>');
    
    messageDiv.appendChild(p);
    chatWindow.appendChild(messageDiv);
    
    chatWindow.scrollTop = chatWindow.scrollHeight; // Автоскрол до низу
    return messageDiv; // Повертаємо елемент, щоб його можна було видалити
}