// JWT helpers
function getToken() { return localStorage.getItem('access_token'); }
function getAuthHeaders(extra = {}) {
    const token = getToken();
    const headers = { ...extra };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
}
function isLoggedIn() { return !!getToken(); }
function logout() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_name');
    window.location.reload();
}
function setText(el, text) {
    if (!el) return;
    el.textContent = text == null ? '' : String(text);
}

// Header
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
        setText(greet, 'Привет, ' + userName + '!');
        const btn = document.createElement('button');
        btn.id = 'logout-btn';
        btn.className = 'btn-login';
        btn.style.cursor = 'pointer';
        setText(btn, 'Выйти');
        btn.addEventListener('click', logout);
        headerActions.appendChild(greet);
        headerActions.appendChild(btn);
    } else {
        if (!token) {
            localStorage.removeItem('user_id');
            localStorage.removeItem('user_name');
        }
        const login = document.createElement('a');
        login.href = 'login.html';
        login.className = 'btn-login';
        setText(login, 'Войти');
        const reg = document.createElement('a');
        reg.href = 'register.html';
        reg.className = 'btn-register';
        setText(reg, 'Регистрация');
        headerActions.appendChild(login);
        headerActions.appendChild(reg);
    }
});

// Toggle password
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

// Auth forms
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
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            let ok = true;
            if (name.value.trim().length < 2) { showError(name, errName, 'Имя должно быть не короче 2 символов'); ok = false; } else clearError(name, errName);
            if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); ok = false; } else clearError(email, errEmail);
            if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); ok = false; } else clearError(pass, errPass);
            if (pass2.value !== pass.value) { showError(pass2, errPass2, 'Пароли не совпадают'); ok = false; } else clearError(pass2, errPass2);
            if (!ok) return;
            const formData = new FormData();
            formData.append('name', name.value.trim());
            formData.append('email', email.value.trim().toLowerCase());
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

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const email = document.getElementById('login-email');
        const pass = document.getElementById('login-password');
        const errEmail = document.getElementById('error-login-email');
        const errPass = document.getElementById('error-login-password');
        const msgBox = document.getElementById('login-success');
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            let ok = true;
            if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); ok = false; } else clearError(email, errEmail);
            if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); ok = false; } else clearError(pass, errPass);
            if (!ok) return;
            const formData = new FormData();
            formData.append('email', email.value.trim().toLowerCase());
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
                    const d = await res.json();
                    showMessage(msgBox, 'Ошибка: ' + d.detail, true);
                }
            } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
        });
    }

    const changePassForm = document.getElementById('change-password-form');
    if (changePassForm) {
        const cur = document.getElementById('current-password');
        const neu = document.getElementById('new-password');
        const neu2 = document.getElementById('new-password2');
        const msgBox = document.getElementById('change-password-msg');
        changePassForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isLoggedIn()) { showMessage(msgBox, 'Нужно войти в аккаунт', true); return; }
            if (neu.value.length < 6) { showMessage(msgBox, 'Новый пароль должен быть не короче 6 символов', true); return; }
            if (neu.value !== neu2.value) { showMessage(msgBox, 'Пароли не совпадают', true); return; }
            const formData = new FormData();
            formData.append('current_password', cur.value);
            formData.append('new_password', neu.value);
            try {
                const res = await fetch('/api/change-password', { method: 'POST', headers: getAuthHeaders(), body: formData });
                if (res.status === 401) { logout(); return; }
                const d = await res.json();
                if (res.ok) {
                    localStorage.setItem('access_token', d.access_token);
                    showMessage(msgBox, d.message, false);
                    changePassForm.reset();
                } else {
                    showMessage(msgBox, 'Ошибка: ' + (d.detail || 'неизвестно'), true);
                }
            } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
        });
    }
});

// Movie page
document.addEventListener('DOMContentLoaded', async () => {
    const titleEl = document.getElementById('movie-title');
    if (!titleEl) return;
    const params = new URLSearchParams(window.location.search);
    const movieId = params.get('id');
    if (!movieId) { setText(titleEl, 'Фильм не найден'); return; }
    try {
        const response = await fetch(`/api/movies/${movieId}`);
        if (!response.ok) throw new Error('Фильм не найден');
        const movie = await response.json();
        setText(document.getElementById('movie-title'), movie.title);
        const metaEl = document.getElementById('movie-meta');
        if (metaEl) setText(metaEl, `${movie.year} • ${movie.genre}`);
        const descEl = document.getElementById('movie-description');
        if (descEl) setText(descEl, movie.description || 'Описание отсутствует');
        const genreEl = document.getElementById('movie-genre');
        if (genreEl) setText(genreEl, movie.genre || '—');
        const yearEl = document.getElementById('movie-year');
        if (yearEl) setText(yearEl, movie.year || '—');
        const poster = document.getElementById('movie-poster');
        if (poster) { poster.src = movie.poster; poster.alt = movie.title; }
        window.currentMovieDbRating = movie.rating;
        window.currentMovieTitle = movie.title_en || movie.title;
        const favBtn = document.getElementById('add-to-favorites');
        if (favBtn) {
            favBtn.dataset.movieId = movie.id;
            if (isLoggedIn()) {
                try {
                    const favResponse = await fetch('/api/favorites', { headers: getAuthHeaders() });
                    if (favResponse.ok) {
                        const favorites = await favResponse.json();
                        if (favorites.some(f => f.id == movie.id)) {
                            setText(favBtn, 'Удалить из избранного');
                            favBtn.classList.remove('btn-primary');
                            favBtn.classList.add('btn-remove');
                        }
                    } else if (favResponse.status === 401) logout();
                } catch (e) { console.error(e); }
            }
        }
        document.dispatchEvent(new Event('movieDataLoaded'));
    } catch (error) {
        console.error(error);
        setText(titleEl, 'Ошибка загрузки фильма');
        const metaEl = document.getElementById('movie-meta');
        if (metaEl) setText(metaEl, 'Не удалось получить данные');
    }
});

// Favorites list + remove
document.addEventListener('DOMContentLoaded', async () => {
    const favGrid = document.getElementById('favorites-grid');
    if (!favGrid) return;
    const loadingText = document.getElementById('loading-text');
    if (!isLoggedIn()) {
        if (loadingText) {
            loadingText.textContent = '';
            const a = document.createElement('a');
            a.href = 'login.html';
            a.style.color = '#3498db';
            a.style.fontWeight = 'bold';
            a.style.textDecoration = 'underline';
            setText(a, 'войдите в аккаунт');
            loadingText.appendChild(document.createTextNode('Чтобы увидеть свои списки, пожалуйста, '));
            loadingText.appendChild(a);
            loadingText.appendChild(document.createTextNode('.'));
        }
        return;
    }
    try {
        const response = await fetch('/api/favorites', { headers: getAuthHeaders() });
        if (response.status === 401) { logout(); return; }
        if (!response.ok) throw new Error('Ошибка загрузки');
        const movies = await response.json();
        favGrid.textContent = '';
        if (movies.length === 0) {
            const p = document.createElement('p');
            p.style.fontSize = '18px';
            p.style.color = '#777';
            p.appendChild(document.createTextNode('В вашем списке пока нет фильмов. Перейдите в '));
            const a = document.createElement('a');
            a.href = 'catalog.html';
            a.style.color = '#3498db';
            a.style.fontWeight = 'bold';
            setText(a, 'каталог');
            p.appendChild(a);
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
            img.src = movie.poster;
            img.alt = 'Постер ' + movie.title;
            const h3 = document.createElement('h3');
            setText(h3, movie.title);
            const year = document.createElement('p');
            year.className = 'year';
            setText(year, movie.year);
            const rating = document.createElement('p');
            rating.className = 'rating';
            setText(rating, '★ ' + (movie.rating != null ? movie.rating : '—'));
            link.appendChild(img); link.appendChild(h3); link.appendChild(year); link.appendChild(rating);
            const removeBtn = document.createElement('button');
            removeBtn.className = 'btn-remove fav-remove-btn';
            removeBtn.type = 'button';
            removeBtn.style.marginTop = '8px';
            removeBtn.style.width = '100%';
            setText(removeBtn, 'Удалить из списка');
            removeBtn.addEventListener('click', async (ev) => {
                ev.preventDefault();
                removeBtn.disabled = true;
                try {
                    const res = await fetch(`/api/favorites?movie_id=${movie.id}`, { method: 'DELETE', headers: getAuthHeaders() });
                    if (res.status === 401) { logout(); return; }
                    if (res.ok) {
                        card.remove();
                        if (!favGrid.querySelector('.movie-card')) location.reload();
                    } else removeBtn.disabled = false;
                } catch (e) { removeBtn.disabled = false; }
            });
            card.appendChild(link);
            card.appendChild(removeBtn);
            favGrid.appendChild(card);
        });
    } catch (error) {
        console.error(error);
        if (loadingText) {
            setText(loadingText, 'Не удалось загрузить избранное.');
            loadingText.style.color = '#e74c3c';
        }
    }
});

// Fav button on movie page
const favBtn = document.getElementById('add-to-favorites');
if (favBtn) {
    favBtn.addEventListener('click', async () => {
        const statusText = document.getElementById('favorite-status');
        if (!isLoggedIn()) {
            if (statusText) { setText(statusText, 'Пожалуйста, войдите в аккаунт.'); statusText.style.color = '#e74c3c'; }
            return;
        }
        const movieId = favBtn.dataset.movieId;
        if (!movieId) return;
        const isFavorite = favBtn.classList.contains('btn-remove');
        favBtn.disabled = true;
        try {
            if (isFavorite) {
                const response = await fetch(`/api/favorites?movie_id=${movieId}`, { method: 'DELETE', headers: getAuthHeaders() });
                if (response.status === 401) { logout(); return; }
                if (response.ok) {
                    setText(favBtn, 'Добавить в список');
                    favBtn.classList.remove('btn-remove');
                    favBtn.classList.add('btn-primary');
                    if (statusText) { setText(statusText, 'Удалено из избранного'); statusText.style.color = '#777'; }
                }
            } else {
                const formData = new FormData();
                formData.append('movie_id', movieId);
                if (statusText) { setText(statusText, 'Отправка...'); statusText.style.color = '#3498db'; }
                const response = await fetch('/api/favorites', { method: 'POST', headers: getAuthHeaders(), body: formData });
                if (response.status === 401) { logout(); return; }
                if (response.ok) {
                    setText(favBtn, 'Удалить из избранного');
                    favBtn.classList.remove('btn-primary');
                    favBtn.classList.add('btn-remove');
                    if (statusText) { setText(statusText, 'Успешно добавлено в избранное!'); statusText.style.color = '#27ae60'; }
                } else {
                    const data = await response.json();
                    if (statusText) { setText(statusText, 'Ошибка: ' + (data.detail || '')); statusText.style.color = 'red'; }
                }
            }
        } catch (error) {
            if (statusText) { setText(statusText, 'Ошибка сети.'); statusText.style.color = 'red'; }
        } finally {
            favBtn.disabled = false;
        }
    });
}

// Contact form
document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contact-form');
    if (!contactForm) return;
    const msgBox = document.getElementById('contact-form-msg');
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('name', (document.getElementById('contact-name').value || '').trim());
        formData.append('email', (document.getElementById('contact-email').value || '').trim().toLowerCase());
        formData.append('message', (document.getElementById('contact-message').value || '').trim());
        try {
            const res = await fetch('/api/contact', { method: 'POST', body: formData });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                if (msgBox) { setText(msgBox, data.message || 'Отправлено'); msgBox.style.color = '#27ae60'; }
                contactForm.reset();
            } else if (msgBox) {
                setText(msgBox, 'Ошибка: ' + (data.detail || 'не удалось отправить'));
                msgBox.style.color = '#e74c3c';
            }
        } catch (err) {
            if (msgBox) { setText(msgBox, 'Сервер недоступен'); msgBox.style.color = '#e74c3c'; }
        }
    });
});
