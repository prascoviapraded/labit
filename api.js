//шапка
document.addEventListener('DOMContentLoaded', () => {
    const headerActions = document.getElementById('header-actions');
    if (!headerActions) return;

    const userId = localStorage.getItem('user_id');
    const userName = localStorage.getItem('user_name');

    if (userId && userName) {
        headerActions.innerHTML = `
            <span style="color: #fff; font-weight: bold; margin-right: 10px;">Привет, ${userName}!</span>
            <button id="logout-btn" class="btn-login" style="cursor: pointer;">Выйти</button>
        `;
        document.getElementById('logout-btn').addEventListener('click', () => {
            localStorage.removeItem('user_id');
            localStorage.removeItem('user_name');
            window.location.reload();
        });
    } else {
        headerActions.innerHTML = `
            <a href="login.html" class="btn-login">Войти</a>
            <a href="register.html" class="btn-register">Регистрация</a>
        `;
    }
});

//глазик в пароле
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.toggle-password').forEach(btn => {
        btn.addEventListener('click', function () {
            const input = this.previousElementSibling;
            if (input.type === 'password') {
                input.type = 'text';
                this.textContent = '🙈';
            } else {
                input.type = 'password';
                this.textContent = '👁';
            }
        });
    });
});

//валидация
document.addEventListener('DOMContentLoaded', () => {
    function showError(input, span, msg) {
        if (input && span) { input.classList.add('error'); span.textContent = msg; }
    }
    function clearError(input, span) {
        if (input && span) { input.classList.remove('error'); span.textContent = ''; }
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    function showMessage(element, text, isError = false) {
        if (!element) return;
        element.textContent = text;
        element.style.display = 'block';
        element.style.color = isError ? '#e74c3c' : '#27ae60';
        element.style.backgroundColor = isError ? '#fadbd8' : '#d4edda';
        element.style.padding = '10px';
        element.style.marginTop = '10px';
        element.style.borderRadius = '5px';
    }

    // РЕГИСТРАЦИЯ
    const regForm = document.getElementById('register-form');
    if (regForm) {
        const name = document.getElementById('reg-name');
        const email = document.getElementById('reg-email');
        const pass = document.getElementById('reg-password');
        const pass2 = document.getElementById('reg-password2');
        const errName = document.getElementById('error-reg-name');
        const errEmail = document.getElementById('error-reg-email');
        const errPass = document.getElementById('error-reg-password');
        const errPass2 = document.getElementById('error-reg-password2');
        const msgBox = document.getElementById('register-success');

        const checkName = () => { if (name.value.trim().length < 2) { showError(name, errName, 'Имя должно быть не короче 2 символов'); return false; } clearError(name, errName); return true; };
        const checkEmail = () => { if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); return false; } clearError(email, errEmail); return true; };
        const checkPass = () => { if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); return false; } clearError(pass, errPass); return true; };
        const checkPass2 = () => { if (pass2.value !== pass.value) { showError(pass2, errPass2, 'Пароли не совпадают'); return false; } clearError(pass2, errPass2); return true; };

        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!checkName() || !checkEmail() || !checkPass() || !checkPass2()) return;

            const formData = new FormData();
            formData.append('name', name.value.trim());
            formData.append('email', email.value.trim());
            formData.append('password', pass.value);

            try {
                const res = await fetch('/api/register', { method: 'POST', body: formData });
                if (res.ok) {
                    showMessage(msgBox, 'Успех! Перенаправление на вход...', false);
                    setTimeout(() => { window.location.href = 'login.html'; }, 2000);
                } else {
                    const d = await res.json();
                    showMessage(msgBox, 'Ошибка: ' + d.detail, true);
                }
            } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
        });
    }

    // ВХОД
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const email = document.getElementById('login-email');
        const pass = document.getElementById('login-password');
        const errEmail = document.getElementById('error-login-email');
        const errPass = document.getElementById('error-login-password');
        const msgBox = document.getElementById('login-success');

        const checkEmail = () => { if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); return false; } clearError(email, errEmail); return true; };
        //const checkPass = () => { if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); return false; } clearError(pass, errPass); return true; };

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!checkEmail()) return;

            const formData = new FormData();
            formData.append('email', email.value.trim());
            formData.append('password', pass.value);

            try {
                const res = await fetch('/api/login', { method: 'POST', body: formData });
                if (res.ok) {
                    const d = await res.json();
                    localStorage.setItem('user_id', d.user_id);
                    localStorage.setItem('user_name', d.name);
                    showMessage(msgBox, 'Привет, ' + d.name + '!', false);
                    setTimeout(() => { window.location.href = 'index.html'; }, 1000);
                } else {
                    const d = await res.json();
                    showMessage(msgBox, 'Ошибка: ' + d.detail, true);
                }
            } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
        });
    }
});

//какталог
document.addEventListener('DOMContentLoaded', async () => {
    const catalogGrid = document.querySelector('.catalog-grid');
    if (!catalogGrid) return;

    try {
        const response = await fetch('/api/movies');
        if (response.ok) {
            const movies = await response.json();
            catalogGrid.innerHTML = '';
            movies.forEach(movie => {
                const card = document.createElement('article');
                card.className = 'movie-card';
                card.dataset.genre = movie.genre;
                card.dataset.year = movie.year;
                card.dataset.rating = movie.rating;
                card.dataset.title = movie.title;
                card.innerHTML = `
                    <a href="movie.html?id=${movie.id}">
                        <img src="${movie.poster}" alt="Постер ${movie.title}">
                        <h3>${movie.title}</h3>
                        <p class="year">${movie.year}</p>
                    </a>
                `;
                catalogGrid.appendChild(card);
            });
            document.dispatchEvent(new Event('moviesLoaded'));
        }
    } catch (error) { console.error('Ошибка каталога:', error); }
});

//страница фильма и кнопка избранное
document.addEventListener('DOMContentLoaded', async () => {
    const movieTitleEl = document.getElementById('movie-title');
    if (!movieTitleEl) return; 

    const urlParams = new URLSearchParams(window.location.search);
    const movieId = urlParams.get('id');
    if (!movieId) {
        movieTitleEl.textContent = 'Фильм не найден';
        return;
    }

    const favBtn = document.getElementById('add-to-favorites');

    // Пока грузим фильм кнопка недоступна
    if (favBtn) {
        favBtn.disabled = true;
        favBtn.style.opacity = '0.6';
        favBtn.style.cursor = 'not-allowed';
    }

    try {
        const response = await fetch(`/api/movies/${movieId}`);
        if (!response.ok) throw new Error('Фильм не найден');

        const movie = await response.json();

        // Заполняем страницу
        document.title = movie.title;
        movieTitleEl.textContent = movie.title;
        document.getElementById('movie-poster').src = movie.poster;
        document.getElementById('movie-poster').alt = `Постер ${movie.title}`;
        document.getElementById('movie-meta').textContent = `${movie.year} • ${movie.genre}`;
        document.getElementById('movie-description').textContent = movie.description || 'Описание отсутствует';
        document.getElementById('movie-genre').textContent = movie.genre || '—';
        document.getElementById('movie-year').textContent = movie.year || '—';

        // Для OMDb
        window.currentMovieTitle = movie.title_en || movie.title;
        document.dispatchEvent(new Event('movieDataLoaded'));

        // ID фильма на кнопке + разблокируем
        if (favBtn) {
            favBtn.dataset.movieId = movie.id;

            // Проверка уже в избранном
            const userId = localStorage.getItem('user_id');
            if (userId) {
                const favResponse = await fetch(`/api/favorites/${userId}`);
                if (favResponse.ok) {
                    const favorites = await favResponse.json();
                    const isAlreadyFavorite = favorites.some(f => f.id == movie.id);

                    if (isAlreadyFavorite) {
                        favBtn.textContent = 'Удалить из избранного';
                        favBtn.classList.remove('btn-primary');
                        favBtn.classList.add('btn-remove');
                    }
                }
            }

            favBtn.disabled = false;
            favBtn.style.opacity = '';
            favBtn.style.cursor = '';
        }
    } catch (error) {
        console.error('Ошибка загрузки фильма:', error);
        movieTitleEl.textContent = 'Не удалось загрузить фильм';
        if (favBtn) {
            favBtn.textContent = 'Ошибка загрузки';
        }
    }
});

//избранные 
document.addEventListener('DOMContentLoaded', async () => {
    const favGrid = document.getElementById('favorites-grid');
    if (!favGrid) return;

    const userId = localStorage.getItem('user_id');
    const loadingText = document.getElementById('loading-text');

    //  Если пользователь НЕ вошел
    if (!userId) {
        if (loadingText) {
            loadingText.innerHTML = 'Чтобы увидеть свои списки, пожалуйста, <a href="login.html" style="color: #3498db; font-weight: bold; text-decoration: underline;">войдите в аккаунт</a>.';
            loadingText.style.fontSize = '18px';
            loadingText.style.color = '#777';
            loadingText.style.marginTop = '20px';
        }
        return;
    }

    //  Если пользователь вошел, загружаем фильмы
    try {
        const response = await fetch(`/api/favorites/${userId}`);

        if (!response.ok) throw new Error('Ошибка загрузки');

        const movies = await response.json();

        favGrid.innerHTML = ''; // Очищаем от текста "Загрузка..."

        //  Если список пуст
        if (movies.length === 0) {
            favGrid.innerHTML = '<p style="font-size: 18px; color: #777; margin-top: 20px;">В вашем списке пока нет фильмов. Перейдите в <a href="catalog.html" style="color: #3498db; font-weight: bold; text-decoration: underline;">каталог</a>, чтобы добавить их.</p>';
            return;
        }

        // Если фильмы есть, создаем карточки
        movies.forEach(movie => {
            const card = document.createElement('article');
            card.className = 'movie-card';

            card.innerHTML = `
                <a href="movie.html?id=${movie.id}">
                    <img src="${movie.poster}" alt="Постер ${movie.title}">
                    <h3>${movie.title}</h3>
                    <p class="year">${movie.year}</p>
                </a>
            `;
            favGrid.appendChild(card);
        });

    } catch (error) {
        console.error('Ошибка загрузки избранного:', error);
        if (loadingText) {
            loadingText.textContent = 'Не удалось загрузить избранное. Убедитесь, что сервер запущен.';
            loadingText.style.color = '#e74c3c';
        }
    }
});

// ДОБАВЛЕНИЕ / УДАЛЕНИЕ ИЗ ИЗБРАННОГО

const favBtn = document.getElementById('add-to-favorites');
if (favBtn) {
    favBtn.addEventListener('click', async () => {
        const userId = localStorage.getItem('user_id');
        const statusText = document.getElementById('favorite-status');

        if (!userId) {
            if (statusText) {
                statusText.textContent = 'Пожалуйста, войдите в аккаунт.';
                statusText.style.color = '#e74c3c';
            }
            //setTimeout(() => { window.location.href = 'login.html'; }, 1500);
            return;
        }

        const movieId = favBtn.dataset.movieId;
        if (!movieId) {
            if (statusText) statusText.textContent = 'Ошибка: ID фильма не найден.';
            return;
        }

        const isFavorite = favBtn.classList.contains('btn-remove');

        if (isFavorite) {
            try {
                const response = await fetch(`/api/favorites?user_id=${userId}&movie_id=${movieId}`, {
                    method: 'DELETE'
                });
                if (response.ok) {
                    favBtn.textContent = 'Добавить в список';
                    favBtn.classList.remove('btn-remove');
                    favBtn.classList.add('btn-primary');
                    if (statusText) {
                        statusText.textContent = 'Удалено из избранного';
                        statusText.style.color = '#777';
                    }
                }
            } catch (error) {
                if (statusText) statusText.textContent = 'Ошибка сети.';
            }
        } else {
            const formData = new FormData();
            formData.append('user_id', userId);
            formData.append('movie_id', movieId);

            try {
                if (statusText) {
                    statusText.textContent = 'Отправка...';
                    statusText.style.color = '#3498db';
                }

                const response = await fetch('/api/favorites', {
                    method: 'POST',
                    body: formData
                });

                if (response.ok) {
                    favBtn.textContent = 'Удалить из избранного';
                    favBtn.classList.remove('btn-primary');
                    favBtn.classList.add('btn-remove');
                    if (statusText) {
                        statusText.textContent = 'Успешно добавлено в избранное!';
                        statusText.style.color = '#27ae60';
                    }
                } else {
                    const data = await response.json();
                    if (statusText) {
                        statusText.textContent = 'Ошибка: ' + (data.detail || 'Неизвестная ошибка');
                        statusText.style.color = 'red';
                    }
                }
            } catch (error) {
                if (statusText) {
                    statusText.textContent = 'Сервер недоступен.';
                    statusText.style.color = 'red';
                }
            }
        }
    });
}