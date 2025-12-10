document.addEventListener('DOMContentLoaded', async () => {
    // Елементи сторінки
    const usernameDisplay = document.getElementById('username-display');
    const quoteDisplay = document.getElementById('quote-display');
    const diarySummary = document.getElementById('diary-summary');
    const logoutButton = document.getElementById('logout-button');

    // 1. Обробка кнопки Виходу 
    logoutButton.addEventListener('click', async () => {
        try {
            await fetch('/api/logout');
            window.location.href = '/index.html';
        } catch (error) {
            console.error('Помилка при виході:', error);
        }
    });

    // 2. Завантаження даних кабінету
    try {
        const response = await fetch('/api/dashboard');
        const data = await response.json();
        if (!response.ok) {
            // Перевірка сесії (якщо 401, перенаправляємо на логін)
            if (response.status === 401 && data.redirectUrl) {
                window.location.href = data.redirectUrl;
            }
            throw new Error(data.error || 'Не вдалося завантажити дані');
        }

        // Оновлюємо елементи на сторінці
        usernameDisplay.textContent = data.username;
        quoteDisplay.textContent = data.quote;

        // Форматуємо звіт про щоденник
        if (data.latestDiaryEntry) {
            const lastEntryDate = new Date(data.latestDiaryEntry);
            const today = new Date();
            
            // Скидаємо час для коректного порівняння днів
            lastEntryDate.setHours(0, 0, 0, 0);
            today.setHours(0, 0, 0, 0);

            const diffTime = Math.abs(today - lastEntryDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); // Різниця в днях

            if (diffDays === 0) {
                diarySummary.innerHTML = 'Ви <span class="highlight">вже вели щоденник</span> сьогодні. Чудова робота!';
            } else if (diffDays === 1) {
                diarySummary.innerHTML = 'Ви вели щоденник <span class="highlight">вчора</span>.';
            } else {
                diarySummary.innerHTML = `Ваш останній запис у щоденнику був <span class="highlight">${diffDays} дні(в) тому</span>.`;
            }
        } else {
            diarySummary.textContent = 'Ви ще не зробили жодного запису у щоденнику. Спробуйте почати!';
        }

    } catch (error) {
        console.error('Помилка завантаження даних кабінету:', error);
        // Відображення помилки на сторінці
        if (usernameDisplay) usernameDisplay.textContent = 'Гість';
        if (quoteDisplay) quoteDisplay.textContent = 'Не вдалося завантажити цитату.';
        if (diarySummary) diarySummary.textContent = 'Не вдалося завантажити активність.';
    }

    // 3. ЛОГІКА РЕДАГУВАННЯ ПРОФІЛЮ (Sidebar) 
    const profileSidebar = document.getElementById('profile-sidebar');
    const profileOverlay = document.getElementById('profile-overlay');
    const profileTrigger = document.getElementById('profile-trigger');
    const closeProfileBtn = document.getElementById('close-profile');
    
    // Елементи форми профілю
    const profileForm = document.getElementById('profile-form');
    const emailInput = document.getElementById('profile-email');
    const phoneInput = document.getElementById('profile-phone');
    const aboutInput = document.getElementById('profile-about');
    const passInput = document.getElementById('profile-password');
    const photoInput = document.getElementById('photo-upload');
    const photoPreview = document.getElementById('photo-preview');
    const profileMsg = document.getElementById('profile-msg');

    // Змінна для зберігання фото у форматі Base64
    let currentAvatarBase64 = null;

    // Відкриття панелі: завантажуємо дані та показуємо сайдбар
    profileTrigger.addEventListener('click', async () => {
        profileSidebar.classList.add('active');
        profileOverlay.classList.add('active');
        await loadProfileData();
    });

    // Функція закриття панелі
    function closeSidebar() {
        profileSidebar.classList.remove('active');
        profileOverlay.classList.remove('active');
        profileMsg.textContent = '';
        passInput.value = ''; // Очищаємо поле пароля
    }

    closeProfileBtn.addEventListener('click', closeSidebar);
    profileOverlay.addEventListener('click', closeSidebar);

    // Завантаження даних профілю з сервера у форму
    async function loadProfileData() {
        try {
            const res = await fetch('/api/profile');
            const user = await res.json();
            if (res.ok) {
                emailInput.value = user.email || '';
                phoneInput.value = user.phone || '';
                aboutInput.value = user.about_me || '';
                // Відображення аватару
                if (user.avatar_data) {
                    currentAvatarBase64 = user.avatar_data;
                    photoPreview.innerHTML = `<img src="${user.avatar_data}" alt="Avatar">`;
                } else {
                    photoPreview.innerHTML = '<span>📷</span>';
                }
            }
        } catch (e) {
            console.error("Помилка завантаження профілю:", e);
        }
    }

    // Обробка вибору нового фото: конвертуємо для відправки
    photoInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(evt) {
                currentAvatarBase64 = evt.target.result; // Це рядок Base64
                photoPreview.innerHTML = `<img src="${currentAvatarBase64}" alt="Preview">`;
            };
            reader.readAsDataURL(file); 
        }
    });

    // Збереження форми профілю
    profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        profileMsg.textContent = 'Збереження...';
        profileMsg.style.color = '#555';

        // Формуємо payload для відправки
        const payload = {
            email: emailInput.value,
            phone: phoneInput.value,
            about_me: aboutInput.value,
            new_password: passInput.value,
            avatar_data: currentAvatarBase64 
        };

        try {
            const res = await fetch('/api/profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (res.ok) {
                profileMsg.textContent = 'Профіль оновлено успішно!';
                profileMsg.style.color = 'green';
                passInput.value = ''; // Скидаємо пароль для безпеки
                
                // Таймер для закриття
                setTimeout(closeSidebar, 1500);
            } else {
                profileMsg.textContent = 'Помилка: ' + data.error;
                profileMsg.style.color = 'red';
            }
        } catch (err) {
            profileMsg.textContent = 'Помилка з\'єднання';
            profileMsg.style.color = 'red';
        }
    });
});