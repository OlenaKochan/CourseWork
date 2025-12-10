document.addEventListener('DOMContentLoaded', () => {
    // Елементи сторінки
    const diaryForm = document.getElementById('diary-entry-form');
    const tableBody = document.getElementById('diary-table-body');
    const formMessage = document.getElementById('form-message');
    const logoutButton = document.getElementById('logout-button');

    // 1. Обробка кнопки виходу 
    logoutButton.addEventListener('click', async () => {
        try {
            await fetch('/api/logout');
            window.location.href = '/index.html';
        } catch (error) {
            console.error('Помилка при виході:', error);
        }
    });

    // 2. Функція завантаження записів за тиждень 
    const loadWeeklyEntries = async () => {
        try {
            const response = await fetch('/api/diary/week');
            const data = await response.json();

            if (!response.ok) {
                // Перевірка сесії
                if (response.status === 401 && data.redirectUrl) window.location.href = data.redirectUrl;
                throw new Error(data.error || 'Не вдалося завантажити записи');
            }
            tableBody.innerHTML = ''; // Очищуємо таблицю
            
            if (data.length === 0) {
                tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #777;">Записів за останній тиждень немає.</td></tr>';
                return;
            }

            // Рендер кожного запису в таблицю
            data.forEach(entry => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td class="col-date">${new Date(entry.entry_date).toLocaleDateString('uk-UA')}</td>
                    <td class="col-emotion">${entry.emotion}</td>
                    <td class="col-intensity">${entry.intensity}/10</td>
                    <td class="col-situation">${entry.situation || ''}</td>
                    <td class="col-conclusion">${entry.conclusion || ''}</td>
                `;
                tableBody.appendChild(row);
            });

        } catch (error) {
            console.error('Помилка завантаження щоденника:', error);
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: red;">${error.message}</td></tr>`;
        }
    };

    //  3. Обробка відправки нової форми (додавання запису)
    diaryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(diaryForm);
        const data = Object.fromEntries(formData.entries());
        try {
            const response = await fetch('/api/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error || 'Не вдалося зберегти запис');
            }

            //Успіх: очищуємо форму та показуємо повідомлення
            formMessage.textContent = 'Запис успішно збережено!';
            formMessage.style.color = 'green';
            formMessage.style.display = 'block';
            diaryForm.reset(); 
            // додатково скидаємо повзунок інтенсивності до початкового значення
            document.querySelector('#intensity + output').value = '5'; 

            loadWeeklyEntries(); // Оновлюємо таблицю

            setTimeout(() => {
                formMessage.style.display = 'none';
            }, 2000);

        } catch (error) {
            formMessage.textContent = error.message;
            formMessage.style.color = 'red';
            formMessage.style.display = 'block';
        }
    });

    // 4. Завантажуємо записи при першому відкритті сторінки 
    loadWeeklyEntries();
});