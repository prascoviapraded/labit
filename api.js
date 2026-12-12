// ==========================================
// JWT / СЕССИЯ — ХЕЛПЕРЫ
// ==========================================
function getToken() {
    return localStorage.getItem('access_token');
}

function getAuthHeaders(extra = {}) {
    const token = getToken();
    const headers = { ...extra };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

function isLoggedIn() {
    return !!getToken();
}

function logout() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_name');
    window.location.reload();
}

/** Безопасная вставка текста (без HTML). */
function setText(el, text) {
    if (el) el.textContent = text == null ? '' : String(text);
}

function escapeAttr(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// ==========================================
// 1. ШАПКА САЙТА (ВХОД / ВЫХОД)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const headerActions = document.getElementById('header-actions');
    if (!headerActions) return;

    const token = getToken();
    const userName = localStorage.getItem('user_name');

    headerActions.textContent = '';

    if (token && userName) {
        const greet = document.createElement('span');
        greet.style.color = '#fff';
        greet.style.fontWeight = 'bold';
        greet.style.marginRight = '10px';
        greet.textContent = 'Привет, ' + userName + '!';

        const logoutBtn = document.createElement('button');
        logoutBtn.id = 'logout-btn';
        logoutBtn.className = 'btn-login';
        logoutBtn.style.cursor = 'pointer';
        logoutBtn.textContent = 'Выйти';
        logoutBtn.addEventListener('click', logout);

        headerActions.appendChild(greet);
        headerActions.appendChild(logoutBtn);
    } else {
        if (!token) {
            localStorage.removeItem('user_id');
            localStorage.removeItem('user_name');
        }
        const loginLink = document.createElement('a');
        loginLink.href = 'login.html';
        loginLink.className = 'btn-login';
        loginLink.textContent = 'Войти';

        const regLink = document.createElement('a');
        regLink.href = 'register.html';
        regLink.className = 'btn-register';
        regLink.textContent = 'Регистрация';

        headerActions.appendChild(loginLink);
        headerActions.appendChild(regLink);
    }
});

// ==========================================
// 2. ГЛАЗ (ПОКАЗ ПАРОЛЯ)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.toggle-password').forEach(btn => {
        btn.addEventListener('click', function () {
            const input = this.previousElementSibling;
            if (!input) return;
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

// ==========================================
// 3. ВАЛИДАЦИЯ + РЕГИСТРАЦИЯ / ВХОД
// ==========================================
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

        const checkName = () => {
            if (name.value.trim().length < 2) {
                showError(name, errName, 'Имя должно быть не короче 2 символов');
                return false;
            }
            clearError(name, errName);
            return true;
        };
        const checkEmail = () => {
            if (!emailPattern.test(email.value.trim())) {
                showError(email, errEmail, 'Введите корректный email');
                return false;
            }
            clearError(email, errEmail);
            return true;
        };
        const checkPass = () => {
            if (pass.value.length < 6) {
                showError(pass, errPass, 'Пароль должен быть не короче 6 символов');
                return false;
            }
            clearError(pass, errPass);
            return true;
        };
        const checkPass2 = () => {
            if (pass2.value !== pass.value) {
                showError(pass2, errPass2, 'Пароли не совпадают');
                return false;
            }
            clearError(pass2, errPass2);
            return true;
        };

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
                    const d = await res.json().catch(() => ({}));
                    showMessage(msgBox, 'Ошибка: ' + (d.detail || res.status), true);
                }
            } catch (err) {
                showMessage(msgBox, 'Сервер недоступен', true);
            }
        });
    }

    // ВХОД — сохраняем JWT
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const email = document.getElementById('login-email');
        const pass = document.getElementById('login-password');
        const errEmail = document.getElementById('error-login-email');
        const errPass = document.getElementById('error-login-password');
        const msgBox = document.getElementById('login-success');

        const checkEmail = () => {
            if (!emailPattern.test(email.value.trim())) {
                showError(email, errEmail, 'Введите корректный email');
                return false;
            }
            clearError(email, errEmail);
            return true;
        };
        const checkPass = () => {
            if (pass.value.length < 6) {
                showError(pass, errPass, 'Пароль должен быть не короче 6 символов');
                return false;
            }
            clearError(pass, errPass);
            return true;
        };

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!checkEmail() || !checkPass()) return;

            const formData = new FormData();
            formData.append('email', email.value.trim());
            formData.append('password', pass.value);

            try {
                const res = await fetch('/api/login', { method: 'POST', body: formData });
                if (res.ok) {
                    const d = await res.json();
                    localStorage.setItem('access_token', d.access_token);
                    localStorage.setItem('user_id', d.user_id);
                    localStorage.setItem('user_name', d.name);
                    showMessage(msgBox, 'Привет, ' + d.name + '!', false);
                    setTimeout(() => { window.location.href = 'index.html'; }, 1000);
                } else {
                    const d = await res.json().catch(() => ({}));
                    showMessage(msgBox, 'Ошибка: ' + (d.detail || res.status), true);
                }
            } catch (err) {
                showMessage(msgBox, 'Сервер недоступен', true);
            }
        });
    }
});

// ==========================================
// 4. СТРАНИЦА ФИЛЬМА
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const titleEl = document.getElementById('movie-title');
    if (!titleEl) return;

    const params = new URLSearchParams(window.location.search);
    const movieId = params.get('id');
    if (!movieId) {
        setText(titleEl, 'Фильм не найден');
        return;
    }

    try {
        const response = await fetch(`/api/movies/${movieId}`);
        if (!response.ok) throw new Error('Фильм не найден');

        const movie = await response.json();

        setText(titleEl, movie.title);
        document.title = movie.title || 'Фильм';

        const metaEl = document.getElementById('movie-meta');
        setText(metaEl, `${movie.year || ''} • ${movie.genre || ''}`);

        const descEl = document.getElementById('movie-description');
        setText(descEl, movie.description || 'Описание отсутствует');

        const genreEl = document.getElementById('movie-genre');
        setText(genreEl, movie.genre || '—');

        const yearEl = document.getElementById('movie-year');
        setText(yearEl, movie.year != null ? String(movie.year) : '—');

        const poster = document.getElementById('movie-poster');
        if (poster) {
            poster.src = movie.poster || '';
            poster.alt = 'Постер ' + (movie.title || '');
        }

        // Кнопка избранного + проверка статуса через JWT
        const favBtn = document.getElementById('add-to-favorites');
        if (favBtn) {
            favBtn.dataset.movieId = String(movie.id);

            if (isLoggedIn()) {
                try {
                    const favResponse = await fetch('/api/favorites', {
                        headers: getAuthHeaders()
                    });
                    if (favResponse.ok) {
                        const favorites = await favResponse.json();
                        const isAlreadyFavorite = favorites.some(f => String(f.id) === String(movie.id));
                        if (isAlreadyFavorite) {
                            favBtn.textContent = 'Удалить из избранного';
                            favBtn.classList.remove('btn-primary');
                            favBtn.classList.add('btn-remove');
                        }
                    } else if (favResponse.status === 401) {
                        logout();
                    }
                } catch (e) {
                    console.error('Не удалось проверить избранное:', e);
                }
            }
        }

        window.currentMovieTitle = movie.title_en || movie.title;
        window.currentMovieDbRating = movie.rating;
        document.dispatchEvent(new Event('movieDataLoaded'));

    } catch (error) {
        console.error(error);
        setText(titleEl, 'Ошибка загрузки фильма');
        const metaEl = document.getElementById('movie-meta');
        setText(metaEl, 'Не удалось получить данные');
    }
});

// ==========================================
// 5. ЗАГРУЗКА ИЗБРАННЫХ + УДАЛЕНИЕ С СТРАНИЦЫ
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const favGrid = document.getElementById('favorites-grid');
    if (!favGrid) return;

    const loadingText = document.getElementById('loading-text');

    if (!isLoggedIn()) {
        if (loadingText) {
            loadingText.textContent = '';
            const text = document.createTextNode('Чтобы увидеть свои списки, пожалуйста, ');
            const link = document.createElement('a');
            link.href = 'login.html';
            link.style.color = '#3498db';
            link.style.fontWeight = 'bold';
            link.style.textDecoration = 'underline';
            link.textContent = 'войдите в аккаунт';
            loadingText.appendChild(text);
            loadingText.appendChild(link);
            loadingText.appendChild(document.createTextNode('.'));
            loadingText.style.fontSize = '18px';
            loadingText.style.color = '#777';
            loadingText.style.marginTop = '20px';
        }
        return;
    }

    async function loadFavorites() {
        try {
            const response = await fetch('/api/favorites', {
                headers: getAuthHeaders()
            });

            if (response.status === 401) {
                logout();
                return;
            }

            if (!response.ok) throw new Error('Ошибка загрузки');

            const movies = await response.json();

            favGrid.textContent = '';

            if (movies.length === 0) {
                const p = document.createElement('p');
                p.style.fontSize = '18px';
                p.style.color = '#777';
                p.style.marginTop = '20px';
                p.appendChild(document.createTextNode('В вашем списке пока нет фильмов. Перейдите в '));
                const link = document.createElement('a');
                link.href = 'catalog.html';
                link.style.color = '#3498db';
                link.style.fontWeight = 'bold';
                link.style.textDecoration = 'underline';
                link.textContent = 'каталог';
                p.appendChild(link);
                p.appendChild(document.createTextNode(', чтобы добавить их.'));
                favGrid.appendChild(p);
                return;
            }

            movies.forEach(movie => {
                const card = document.createElement('article');
                card.className = 'movie-card';

                const link = document.createElement('a');
                link.href = `movie.html?id=${movie.id}`;

                const img = document.createElement('img');
                img.src = movie.poster || '';
                img.alt = 'Постер ' + (movie.title || '');

                const h3 = document.createElement('h3');
                h3.textContent = movie.title || '';

                const year = document.createElement('p');
                year.className = 'year';
                year.textContent = movie.year != null ? String(movie.year) : '';

                const rating = document.createElement('p');
                rating.className = 'rating';
                rating.textContent = '★ ' + (movie.rating != null ? movie.rating : '—');

                link.appendChild(img);
                link.appendChild(h3);
                link.appendChild(year);
                link.appendChild(rating);

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'btn-remove';
                removeBtn.style.marginTop = '8px';
                removeBtn.style.width = '100%';
                removeBtn.textContent = 'Удалить из списка';
                removeBtn.addEventListener('click', async (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    removeBtn.disabled = true;
                    try {
                        const res = await fetch(`/api/favorites?movie_id=${movie.id}`, {
                            method: 'DELETE',
                            headers: getAuthHeaders()
                        });
                        if (res.status === 401) {
                            logout();
                            return;
                        }
                        if (res.ok) {
                            card.remove();
                            if (!favGrid.querySelector('.movie-card')) {
                                loadFavorites();
                            }
                        } else {
                            removeBtn.disabled = false;
                        }
                    } catch (e) {
                        removeBtn.disabled = false;
                    }
                });

                card.appendChild(link);
                card.appendChild(removeBtn);
                favGrid.appendChild(card);
            });

        } catch (error) {
            console.error('Ошибка загрузки избранного:', error);
            if (loadingText) {
                loadingText.textContent = 'Не удалось загрузить избранное. Убедитесь, что сервер запущен.';
                loadingText.style.color = '#e74c3c';
            }
        }
    }

    await loadFavorites();
});

// ==========================================
// 6. ДОБАВЛЕНИЕ / УДАЛЕНИЕ ИЗ ИЗБРАННОГО (страница фильма)
// ==========================================
const favBtn = document.getElementById('add-to-favorites');
if (favBtn) {
    favBtn.addEventListener('click', async () => {
        const statusText = document.getElementById('favorite-status');

        if (!isLoggedIn()) {
            if (statusText) {
                statusText.textContent = 'Пожалуйста, войдите в аккаунт.';
                statusText.style.color = '#e74c3c';
            }
            return;
        }

        const movieId = favBtn.dataset.movieId;
        if (!movieId) {
            if (statusText) statusText.textContent = 'Ошибка: ID фильма не найден.';
            return;
        }

        const isFavorite = favBtn.classList.contains('btn-remove');
        favBtn.disabled = true;

        if (isFavorite) {
            try {
                const response = await fetch(`/api/favorites?movie_id=${movieId}`, {
                    method: 'DELETE',
                    headers: getAuthHeaders()
                });

                if (response.status === 401) {
                    logout();
                    return;
                }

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
            } finally {
                favBtn.disabled = false;
            }
        } else {
            const formData = new FormData();
            formData.append('movie_id', movieId);

            try {
                if (statusText) {
                    statusText.textContent = 'Отправка...';
                    statusText.style.color = '#3498db';
                }

                const response = await fetch('/api/favorites', {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: formData
                });

                if (response.status === 401) {
                    logout();
                    return;
                }

                if (response.ok) {
                    favBtn.textContent = 'Удалить из избранного';
                    favBtn.classList.remove('btn-primary');
                    favBtn.classList.add('btn-remove');
                    if (statusText) {
                        statusText.textContent = 'Успешно добавлено в избранное!';
                        statusText.style.color = '#27ae60';
                    }
                } else {
                    const data = await response.json().catch(() => ({}));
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
            } finally {
                favBtn.disabled = false;
            }
        }
    });
}

// ==========================================
// 7. ФОРМА КОНТАКТОВ
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contact-form');
    if (!contactForm) return;

    const msgEl = document.getElementById('contact-form-msg');

    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const name = (document.getElementById('contact-name') || {}).value || '';
        const email = (document.getElementById('contact-email') || {}).value || '';
        const message = (document.getElementById('contact-message') || {}).value || '';

        const formData = new FormData();
        formData.append('name', name.trim());
        formData.append('email', email.trim());
        formData.append('message', message.trim());

        const submitBtn = contactForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;

        try {
            const res = await fetch('/api/contact', { method: 'POST', body: formData });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                if (msgEl) {
                    msgEl.textContent = data.message || 'Заявка отправлена. Спасибо!';
                    msgEl.style.color = '#27ae60';
                }
                contactForm.reset();
            } else {
                if (msgEl) {
                    msgEl.textContent = 'Ошибка: ' + (data.detail || res.status);
                    msgEl.style.color = '#e74c3c';
                }
            }
        } catch (err) {
            if (msgEl) {
                msgEl.textContent = 'Сервер недоступен';
                msgEl.style.color = '#e74c3c';
            }
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
});

// ==========================================
// 8. СМЕНА ПАРОЛЯ
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('change-password-form');
    if (!form) return;

    const msgBox = document.getElementById('change-password-msg');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!isLoggedIn()) {
            if (msgBox) {
                msgBox.textContent = 'Нужно войти в аккаунт';
                msgBox.style.color = '#e74c3c';
            }
            return;
        }

        const current = document.getElementById('current-password');
        const next = document.getElementById('new-password');
        const next2 = document.getElementById('new-password2');

        if (!next || next.value.length < 6) {
            if (msgBox) {
                msgBox.textContent = 'Новый пароль должен быть не короче 6 символов';
                msgBox.style.color = '#e74c3c';
            }
            return;
        }
        if (!next2 || next.value !== next2.value) {
            if (msgBox) {
                msgBox.textContent = 'Пароли не совпадают';
                msgBox.style.color = '#e74c3c';
            }
            return;
        }

        const formData = new FormData();
        formData.append('current_password', current ? current.value : '');
        formData.append('new_password', next.value);

        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;

        try {
            const res = await fetch('/api/change-password', {
                method: 'POST',
                headers: getAuthHeaders(),
                body: formData
            });
            const data = await res.json().catch(() => ({}));

            if (res.status === 401) {
                logout();
                return;
            }

            if (res.ok) {
                if (data.access_token) {
                    localStorage.setItem('access_token', data.access_token);
                }
                if (msgBox) {
                    msgBox.textContent = data.message || 'Пароль изменён';
                    msgBox.style.color = '#27ae60';
                }
                form.reset();
            } else {
                if (msgBox) {
                    msgBox.textContent = 'Ошибка: ' + (data.detail || res.status);
                    msgBox.style.color = '#e74c3c';
                }
            }
        } catch (err) {
            if (msgBox) {
                msgBox.textContent = 'Сервер недоступен';
                msgBox.style.color = '#e74c3c';
            }
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
});
