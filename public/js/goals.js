document.addEventListener('DOMContentLoaded', () => {
    // Елементи сторінки
    const addGoalForm = document.getElementById('add-goal-form');
    const newGoalTextInput = document.getElementById('new-goal-text');
    const goalsList = document.getElementById('goals-list');
    const formMessage = document.getElementById('goal-form-message');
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

    //  2. Функція завантаження цілей з сервера та відображення їх у списку 
    const loadGoals = async () => {
        try {
            const response = await fetch('/api/goals');
            const goals = await response.json();

            if (!response.ok) {
                // Якщо 401 (Не авторизований), перенаправляємо на логін
                if (response.status === 401) window.location.href = '/login.html';
                throw new Error(goals.error || 'Не вдалося завантажити цілі');
            }
            goalsList.innerHTML = ''; // Очищуємо список
            // Якщо список цілей порожній
            if (goals.length === 0) {
                goalsList.innerHTML = '<p style="color: #777;">Ви ще не додали жодної цілі. Почніть з малого!</p>';
                return;
            }
            // Рендер кожної цілі
            goals.forEach(goal => {
                const li = document.createElement('li');
                // Створюємо чекбокс
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.id = `goal-${goal.id}`;
                checkbox.dataset.goalId = goal.id; 
                checkbox.checked = goal.completed_today; // Встановлюємо стан
                // Створюємо текстове поле для цілі
                const label = document.createElement('label');
                label.htmlFor = `goal-${goal.id}`;
                label.textContent = goal.goal_text;
                if (goal.completed_today) {
                    label.classList.add('completed'); // Додаємо клас для стилізації
                }

                li.appendChild(checkbox);
                li.appendChild(label);
                goalsList.appendChild(li);
                
                // Додаємо обробник на зміну стану чекбоксу
                checkbox.addEventListener('change', () => toggleGoalCompletion(goal.id, checkbox.checked, label));
            });
        } catch (error) {
            console.error('Помилка завантаження цілей:', error);
            goalsList.innerHTML = `<p style="color: red;">${error.message}</p>`;
        }
    };

    // 3. Функція для відмітки/зняття відмітки цілі 
    const toggleGoalCompletion = async (goal_id, isComplete, label) => {
        try {
            const response = await fetch('/api/goals/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ goal_id: goal_id, complete: isComplete })
            });
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error || 'Не вдалося оновити ціль');
            }

            // Успішне оновлення: змінюємо вигляд тексту
            if (isComplete) {
                label.classList.add('completed');
            } else {
                label.classList.remove('completed');
            }

        } catch (error) {
            console.error('Помилка оновлення цілі:', error);
            alert(error.message); // Повідомляємо про помилку
        }
    };

    // 4. Обробка форми додавання нової цілі 
    addGoalForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const goal_text = newGoalTextInput.value.trim();
        if (!goal_text) return; // Не відправляємо порожній текст

        try {
            const response = await fetch('/api/goals', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ goal_text: goal_text })
            });
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error || 'Не вдалося додати ціль');
            }

            // Успіх: очищуємо поле та показуємо повідомлення
            newGoalTextInput.value = ''; 
            formMessage.textContent = 'Ціль успішно додано!';
            formMessage.style.color = 'green';
            formMessage.style.display = 'block';
            
            loadGoals(); // Оновлюємо список цілей
            // Приховуємо повідомлення через 2 секунди
            setTimeout(() => {
                formMessage.style.display = 'none';
            }, 2000);

        } catch (error) {
            // Помилка
            formMessage.textContent = error.message;
            formMessage.style.color = 'red';
            formMessage.style.display = 'block';
        }
    });
    // 5. Завантажуємо цілі при першому відкритті сторінки 
    loadGoals();
});