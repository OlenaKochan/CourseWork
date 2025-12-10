let currentPatientId = null; // ID пацієнта, з яким відкрито чат
let myId = null; // ID психолога
let currentAvatarBase64 = null; // Змінна для редагування власного аватару

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Отримуємо ID психолога (перевірка сесії)
    try {
        const sessionRes = await fetch('/api/session');
        const sessionData = await sessionRes.json();
        
        if (!sessionRes.ok) {
            window.location.href = '/login.html';
            return;
        }
        myId = sessionData.userId;
    } catch (e) {
        console.error("Помилка сесії:", e);
        window.location.href = '/login.html';
        return;
    }

    // 2. Обробка кнопки Вихід
    const logoutBtn = document.getElementById('logout-button');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await fetch('/api/logout');
            window.location.href = '/index.html';
        });
    }

    // 3. Завантажуємо список пацієнтів
    loadPatients();

    // 4. "Мій Профіль" (лівий сайдбар)
    setupMyProfileLogic();

    // 5. "Інфо Пацієнта" (правий сайдбар)
    setupPatientInfoLogic();

    // 6. Обробка форми відправки повідомлення пацієнту
    const chatForm = document.getElementById('t-chat-form');
    if (chatForm) {
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = document.getElementById('t-message-input');
            const text = input.value.trim();
            if (!text || !currentPatientId) return; // Не відправляємо, якщо немає тексту або пацієнта

            try {
                // Відправляємо повідомлення в приватний чат
                await fetch('/api/private_chat', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ receiver_id: currentPatientId, message: text })
                });

                input.value = '';
                loadChat(currentPatientId); // Оновлюємо чат після відправки
            } catch (e) {
                console.error("Помилка відправки:", e);
            }
        });
    }

    // Автооновлення чату кожні 3 секунди
    setInterval(() => {
        if (currentPatientId) loadChat(currentPatientId);
    }, 3000);
});

// Редагування профілю психолога
function setupMyProfileLogic() {
    const sidebar = document.getElementById('profile-sidebar');
    const overlay = document.getElementById('profile-overlay');
    const trigger = document.getElementById('profile-trigger');
    const closeBtn = document.getElementById('close-profile');
    const form = document.getElementById('profile-form');
    const photoInput = document.getElementById('photo-upload');

    // Відкриття сайдбару та завантаження даних
    if (trigger) {
        trigger.addEventListener('click', async () => {
            sidebar.classList.add('active');
            overlay.classList.add('active');
            await loadMyProfileData();
        });
    }

    // Функція Закриття
    function close() {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    }
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (overlay) overlay.addEventListener('click', close);

    // Завантаження даних психолога у форму
    async function loadMyProfileData() {
        try {
            const res = await fetch('/api/profile');
            const user = await res.json();
            if(res.ok) {
                document.getElementById('profile-email').value = user.email || '';
                document.getElementById('profile-phone').value = user.phone || '';
                document.getElementById('profile-about').value = user.about_me || '';
                currentAvatarBase64 = user.avatar_data;
                // Відображення аватару
                if(user.avatar_data) {
                    document.getElementById('photo-preview').innerHTML = `<img src="${user.avatar_data}" style="width:100%;height:100%;object-fit:cover;">`;
                }
            }
        } catch(e) { console.error(e); }
    }

    // Обробка зміни фото: конвертація у Base64
    if (photoInput) {
        photoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if(file) {
                const reader = new FileReader();
                reader.onload = (evt) => {
                    currentAvatarBase64 = evt.target.result;
                    document.getElementById('photo-preview').innerHTML = `<img src="${currentAvatarBase64}" style="width:100%;height:100%;object-fit:cover;">`;
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // Збереження форми профілю
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const msg = document.getElementById('profile-msg');
            msg.textContent = 'Збереження...';
            
            // Збір даних для відправки
            const payload = {
                email: document.getElementById('profile-email').value,
                phone: document.getElementById('profile-phone').value,
                about_me: document.getElementById('profile-about').value,
                new_password: document.getElementById('profile-password').value,
                avatar_data: currentAvatarBase64
            };

            try {
                // Відправка оновлення на сервер
                const res = await fetch('/api/profile', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify(payload)
                });
                if(res.ok) {
                    msg.textContent = 'Успішно!';
                    msg.style.color = 'green';
                    setTimeout(close, 1000);
                } else {
                    const data = await res.json();
                    msg.textContent = 'Помилка: ' + (data.error || 'Unknown');
                    msg.style.color = 'red';
                }
            } catch (err) {
                msg.textContent = 'Помилка мережі';
                msg.style.color = 'red';
            }
        });
    }
}

// Інформація про пацієнта (перегляд) 
function setupPatientInfoLogic() {
    const sidebar = document.getElementById('patient-info-sidebar');
    const overlay = document.getElementById('profile-overlay'); 
    const btn = document.getElementById('patient-info-btn');
    const closeBtn = document.getElementById('close-patient-info');

    // Відкриття сайдбару про пацієнта
    if (btn) {
        btn.addEventListener('click', async () => {
            if(!currentPatientId) return; // Відкриваємо тільки якщо обрано пацієнта
            sidebar.classList.add('active');
            overlay.classList.add('active'); 
            // Завантажуємо дані 
            try {
                const res = await fetch(`/api/user-info/${currentPatientId}`);
                const user = await res.json();
                if(res.ok) {
                    // Заповнюємо інформацією
                    document.getElementById('p-info-name').textContent = user.username;
                    document.getElementById('p-info-email').textContent = user.email;
                    document.getElementById('p-info-phone').textContent = user.phone || 'Не вказано';
                    document.getElementById('p-info-about').textContent = user.about_me || 'Немає опису';
                    
                    const img = document.getElementById('p-info-img');
                    const ph = document.getElementById('p-info-placeholder');
                    // Відображення аватару
                    if(user.avatar_data) {
                        img.src = user.avatar_data;
                        img.style.display = 'block';
                        ph.style.display = 'none';
                    } else {
                        img.style.display = 'none';
                        ph.style.display = 'block';
                    }
                }
            } catch(e) { console.error(e); }
        });
    }

    // Закриття
    function close() {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    }
    if (closeBtn) closeBtn.addEventListener('click', close);
}


// ---- завантаження пацієнтів ----
async function loadPatients() {
    try {
        const res = await fetch('/api/therapist/patients');
        const patients = await res.json();
        const container = document.getElementById('patients-container');
        container.innerHTML = '';

        if (patients.length === 0) {
            container.innerHTML = '<p style="padding:15px;">У вас поки немає активних діалогів.</p>';
            return;
        }
        // Рендер кожного пацієнта у списку
        patients.forEach(user => {
            const div = document.createElement('div');
            div.className = 'patient-item';
            div.onclick = () => selectPatient(user.id, user.username, div); // При натисканні обираємо пацієнта
            
            let avatarHtml = `<div class="patient-avatar">👤</div>`;
            if (user.avatar_data) {
                avatarHtml = `<img src="${user.avatar_data}" class="patient-avatar">`;
            }
            div.innerHTML = `
                ${avatarHtml}
                <div>
                    <div style="font-weight:600;">${user.username}</div>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error(e);
    }
}

// Функція вибору пацієнта для відкриття чату
function selectPatient(id, name, element) {
    currentPatientId = id;
    // Візуальна підсвітка обраного елемента
    document.querySelectorAll('.patient-item').forEach(el => el.classList.remove('active'));
    element.classList.add('active');
    // Оновлення заголовка чату
    document.getElementById('chat-header-title').textContent = `Чат з: ${name}`;
    // Показуємо елементи чату
    document.getElementById('patient-info-btn').style.display = 'block';
    document.getElementById('t-chat-form').style.display = 'flex';
    // Завантаження чату
    loadChat(id);
}

// Функція завантаження історії чату з конкретним пацієнтом
async function loadChat(partnerId) {
    const res = await fetch(`/api/private_chat/${partnerId}`);
    const messages = await res.json();
    const chatWindow = document.getElementById('t-chat-window');
    chatWindow.innerHTML = '';

    messages.forEach(msg => {
        const div = document.createElement('div');
        // Визначаємо клас: 'msg-me' (справа) якщо відправник - я, інакше 'msg-patient' (зліва)
        div.className = msg.sender_id === myId ? 'msg-me' : 'msg-patient';
        div.textContent = msg.message;
        chatWindow.appendChild(div);
    });
    chatWindow.scrollTop = chatWindow.scrollHeight; // Автоскрол
}