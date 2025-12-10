// Отримуємо ID співрозмовника з URL
        const urlParams = new URLSearchParams(window.location.search);
        const partnerId = urlParams.get('partnerId');
        // Елементи сторінки
        const chatWindow = document.getElementById('chat-window');
        const chatForm = document.getElementById('chat-form');
        const messageInput = document.getElementById('message-input');
        const micButton = document.getElementById('mic-btn');
        let myId = null; // Змінна для зберігання ID поточного користувача

        document.addEventListener('DOMContentLoaded', async () => {
            // 1. Отримуємо сесію 
            try {
                const sessionRes = await fetch('/api/session');
                const sessionData = await sessionRes.json();
                
                if (!sessionRes.ok) {
                    window.location.href = '/login.html'; // Перенаправляємо, якщо немає сесії
                    return;
                }
                myId = sessionData.userId; // Зберігаємо свій ID
                // 2. Завантажуємо дані психолога (так само як в chat_client.js)
                loadTherapistInfo();
                // 3. Завантажуємо повідомлення 
                if(partnerId) {
                    loadMessages();
                    // Автооновлення кожні 3 сек для отримання нових повідомлень
                    setInterval(loadMessages, 3000); 
                } else {
                    alert("Помилка: Не обрано співрозмовника");
                    window.location.href = '/chat.html';
                }
            } catch (error) {
                console.error("Помилка ініціалізації:", error);
            }
        });

        // Завантаження профілю психолога в сайдбар 
        async function loadTherapistInfo() {
            try {
                // Використовуємо існуюче API
                const response = await fetch('/api/therapist');
                const data = await response.json();
                const container = document.getElementById('therapist-profile-container');
                
                if (data.found && data.therapist) {
                    const t = data.therapist;
                    // Заповнюємо дані
                    document.getElementById('therapist-name').textContent = t.username;
                    document.getElementById('therapist-desc').textContent = t.about_me || "Психолог";
                    document.getElementById('therapist-phone').textContent = t.phone || "Приховано";
                    document.getElementById('therapist-email').textContent = t.email;
                    // Відображення аватару
                    const img = document.getElementById('therapist-avatar');
                    const placeholder = document.getElementById('therapist-placeholder');
                    if (t.avatar_data) {
                        img.src = t.avatar_data;
                        img.style.display = 'block';
                        placeholder.style.display = 'none';
                    }
                    container.style.display = 'block';
                }
            } catch (e) { console.error(e); }
        }

        // Завантаження повідомлень з співрозмовником 
        async function loadMessages() {
            try {
                const res = await fetch(`/api/private_chat/${partnerId}`);
                const messages = await res.json();
        
                chatWindow.innerHTML = ''; // очищаємо перед оновленням
                if (messages.length === 0) {
                    chatWindow.innerHTML = '<p style="text-align:center; color:#999; margin-top:20px;">Тут поки немає повідомлень. Напишіть першим!</p>';
                    return;
                }

                messages.forEach(msg => {
                    // Визначаємо, чиє повідомлення моє чи партнера
                    const className = msg.sender_id === myId ? 'user-message' : 'ai-message';
                    appendMessage(msg.message, className, false); // Передаємо false, щоб не скролити при оновленні історії
                });
                
                // Скролимо донизу після завантаження всієї історії
                chatWindow.scrollTop = chatWindow.scrollHeight; 
            } catch (e) { console.error(e); }
        }

        // Допоміжна функція малювання повідомлення
        function appendMessage(text, className, shouldScroll = true) {
            const messageDiv = document.createElement('div');
            messageDiv.className = `message ${className}`;
            const p = document.createElement('p');
            p.innerHTML = text.replace(/\n/g, '<br>');
            messageDiv.appendChild(p);
            chatWindow.appendChild(messageDiv);
            if (shouldScroll) {
                 chatWindow.scrollTop = chatWindow.scrollHeight; // Автоскрол
            }
        }

        //  Обробка відправки повідомлення 
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const text = messageInput.value.trim();
            if(!text) return;

            // Миттєве відображення 
            appendMessage(text, 'user-message');
            messageInput.value = '';

            try {
                // Відправляємо повідомлення на сервер
                await fetch('/api/private_chat', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ receiver_id: partnerId, message: text })
                });
                // loadMessages() викличеться інтервалом
            } catch(e) {
                appendMessage("Помилка відправки", "error-message");
            }
        });

        // голосовий ввід (Копія з chat_client.js) 
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

        if (SpeechRecognition) {
            const recognition = new SpeechRecognition();
            recognition.lang = 'uk-UA';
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
                messageInput.placeholder = "Напишіть повідомлення...";
            };

            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                messageInput.value = transcript;
            };

            recognition.onerror = (event) => {
                console.error("Mic Error:", event.error);
                micButton.classList.remove('recording');
            };
        } else {
            micButton.style.display = 'none';
        }