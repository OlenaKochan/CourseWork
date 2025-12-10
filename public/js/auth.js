document.addEventListener('DOMContentLoaded', () => {
    // Елементи для форм та повідомлень
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const errorMessageDiv = document.getElementById('error-message');
    const successMessageDiv = document.getElementById('success-message');

    // Перевіряємо, чи ми на сторінці входу
    if (loginForm) {
        document.body.classList.add('form-page');
        
        // --- Обробка форми входу (логін) ---
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault(); 
            
            // Збираємо дані з форми
            const formData = new FormData(loginForm);
            const data = Object.fromEntries(formData.entries());

            try {
                // Надсилаємо запит на API для входу
                const response = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                const responseData = await response.json();

                if (response.ok) {
                    // Успішний вхід: перенаправляємо на кабінет
                    window.location.href = responseData.redirectUrl || '/dashboard.html';
                } else {
                    // Обробка помилки входу 
                    errorMessageDiv.textContent = responseData.error || 'Помилка входу.';
                    errorMessageDiv.style.display = 'block';
                }
            } catch (error) {
                // Помилка мережі
                errorMessageDiv.textContent = 'Помилка мережі. Спробуйте пізніше.';
                errorMessageDiv.style.display = 'block';
            }
        });
    }

    // Перевіряємо, чи ми на сторінці реєстрації
    if (registerForm) {
        document.body.classList.add('form-page');

        // --- Обробка форми реєстрації ---
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault(); 
            // Збираємо дані з форми
            const formData = new FormData(registerForm);
            const data = Object.fromEntries(formData.entries());
            try {
                // Надсилаємо запит на API для реєстрації
                const response = await fetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                if (response.ok) {
                    // Успішна реєстрація: перенаправляємо на сторінку входу
                    errorMessageDiv.style.display = 'none';
                    successMessageDiv.textContent = 'Успішно зареєстровано! Перенаправляємо на сторінку входу...';
                    successMessageDiv.style.display = 'block';
                    
                    setTimeout(() => {
                        window.location.href = '/login.html';
                    }, 2000);

                } else {
                    // Помилка реєстрації
                    const errorData = await response.json();
                    successMessageDiv.style.display = 'none';
                    errorMessageDiv.textContent = errorData.error || 'Помилка реєстрації.';
                    errorMessageDiv.style.display = 'block';
                }
            } catch (error) {
                // Помилка мережі
                successMessageDiv.style.display = 'none';
                errorMessageDiv.textContent = 'Помилка мережі. Спробуйте пізніше.';
                errorMessageDiv.style.display = 'block';
            }
        });
    }
});