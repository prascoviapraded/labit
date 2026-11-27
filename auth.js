document.addEventListener('DOMContentLoaded', () => {
    const regForm = document.getElementById('register-form');

    if (regForm) {
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault(); // Отменяем обычную отправку формы

            // Собираем данные
            const name = document.getElementById('reg-name').value;
            const email = document.getElementById('reg-email').value;
            const password = document.getElementById('reg-password').value;

            // Подготавливаем данные для отправки на сервер
            const formData = new FormData();
            formData.append('name', name);
            formData.append('email', email);
            formData.append('password', password);

            try {
                // Стучимся на наш сервер FastAPI
                const response = await fetch('http://127.0.0.1:8000/api/register', {
                    method: 'POST',
                    body: formData
                });

                const data = await response.json();

                if (response.ok) {
                    // Если сервер ответил успехом
                    alert('Регистрация прошла успешно! Теперь можно войти.');
                    window.location.href = 'login.html'; // Перекидываем на вход
                } else {
                    // Если ошибка (например, email уже занят)
                    alert('Ошибка: ' + data.detail);
                }
            } catch (error) {
                console.error(error);
                alert('Сервер недоступен. Убедитесь, что он запущен в терминале.');
            }
        });
    }
});