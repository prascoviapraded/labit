// =============================================================================
// api.js — общий клиентский скрипт сайта Absolute Cinema
// JWT в localStorage, шапка «Аккаунт», формы, фильм, избранное, смена пароля
// Подключается: <script src="api.js"></script>
// =============================================================================

// --- JWT / сессия (не HttpOnly-cookie; «Выйти» только чистит localStorage) ---
# АВТОРИЗАЦИЯ В БРАУЗЕРЕ
# localStorage — хранилище браузера, сохраняющее значения между перезагрузками.
# access_token затем прикладывается к запросам к защищённым API-маршрутам.
function getToken() {
  return localStorage.getItem('access_token');
}
# СОЗДАНИЕ HTTP-ЗАГОЛОВКОВ С ТОКЕНОМ
# extra позволяет передать дополнительные заголовки; spread-копия не меняет исходный объект.
# Bearer — стандартная схема передачи JWT в заголовке Authorization.
function getAuthHeaders(extra = {}) {
  const token = getToken();
  const headers = { ...extra };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}
# Это только проверка наличия токена в браузере, а не проверка его подлинности.
# Реальную валидность токена всегда проверяет сервер.
function isLoggedIn() { return !!getToken(); }
# ЛОКАЛЬНЫЙ ВЫХОД
# Удаляем токен и сохранённые сведения о пользователе, затем перезагружаем страницу.
# Серверная запись пользователя при этом не удаляется.
function logout() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('user_id');
  localStorage.removeItem('user_name');
  window.location.reload();
}
// Безопасная подстановка текста (не innerHTML — защита от XSS)
# БЕЗОПАСНОЕ ИЗМЕНЕНИЕ ТЕКСТА DOM-ЭЛЕМЕНТА
# textContent отображает строку как текст, не интерпретируя её как HTML-разметку.
# Это важно для данных, которые пришли с сервера или введены пользователем.
function setText(el, text) {
  if (el) el.textContent = text == null ? '' : String(text);
}

# ИНИЦИАЛИЗАЦИЯ ШАПКИ ПОСЛЕ ПОСТРОЕНИЯ DOM
# DOMContentLoaded означает, что HTML уже разобран браузером и элементы можно искать.
// --- Шапка: меню «Аккаунт» или Войти/Регистрация ---
document.addEventListener('DOMContentLoaded', () => {
  const headerActions = document.getElementById('header-actions');
  if (!headerActions) return;
  const token = getToken();
  const userName = localStorage.getItem('user_name');
  headerActions.textContent = '';
  if (token && userName) {
    const menu = document.createElement('div');
    menu.className = 'account-menu';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'account-menu-btn';
    trigger.setAttribute('aria-haspopup', 'true');
    trigger.setAttribute('aria-expanded', 'false');
    const label = document.createElement('span');
    label.className = 'account-menu-label';
    label.textContent = 'Аккаунт';
    const nameEl = document.createElement('span');
    nameEl.className = 'account-menu-name';
    nameEl.textContent = userName; // textContent, не innerHTML
    const chevron = document.createElement('span');
    chevron.className = 'account-menu-chevron';
    chevron.textContent = '▾';
    trigger.appendChild(label);
    trigger.appendChild(nameEl);
    trigger.appendChild(chevron);
    const dropdown = document.createElement('div');
    dropdown.className = 'account-dropdown';
    dropdown.setAttribute('role', 'menu');
    const changeLink = document.createElement('a');
    changeLink.href = 'change-password.html';
    changeLink.className = 'account-dropdown-item';
    changeLink.setAttribute('role', 'menuitem');
    changeLink.textContent = 'Изменить пароль';
    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'account-dropdown-item account-dropdown-logout';
    logoutBtn.setAttribute('role', 'menuitem');
    logoutBtn.textContent = 'Выйти';
    logoutBtn.addEventListener('click', logout);
    dropdown.appendChild(changeLink);
    dropdown.appendChild(logoutBtn);
    menu.appendChild(trigger);
    menu.appendChild(dropdown);
    headerActions.appendChild(menu);
    const setOpen = (open) => {
      menu.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!menu.classList.contains('is-open'));
    });
    document.addEventListener('click', () => setOpen(false));
    menu.addEventListener('click', (e) => e.stopPropagation());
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
  // Страница смены пароля — только для вошедших
  if (document.getElementById('change-password-form') && !isLoggedIn()) {
    window.location.href = 'login.html';
  }
});

# ПЕРЕКЛЮЧАТЕЛЬ ВИДИМОСТИ ПАРОЛЯ
# Находит все кнопки .toggle-password на текущей странице и связывает каждую с полем рядом.
// --- Глаз у полей пароля ---
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.toggle-password').forEach(btn => {
    btn.addEventListener('click', function () {
      const input = this.previousElementSibling;
      if (!input) return;
      if (input.type === 'password') { input.type = 'text'; this.textContent = '🙈'; }
      else { input.type = 'password'; this.textContent = '👁'; }
    });
  });
});

# ОБРАБОТКА ФОРМ РЕГИСТРАЦИИ И АВТОРИЗАЦИИ
# Один общий скрипт подключён к нескольким страницам, поэтому сначала проверяем,
# существует ли нужная форма. На странице без формы соответствующий блок ничего не делает.
// --- Регистрация и вход ---
document.addEventListener('DOMContentLoaded', () => {
  // showError помечает поле классом error и показывает сообщение в соседнем span.
  // Проверка input и span защищает от обращения к отсутствующим элементам.
  function showError(input, span, msg) { if (input && span) { input.classList.add('error'); span.textContent = msg; } }
  // Снимает визуальную ошибку и очищает текст подсказки после успешной проверки.
  function clearError(input, span) { if (input && span) { input.classList.remove('error'); span.textContent = ''; } }
  // Базовая проверка синтаксиса email. Она не доказывает, что ящик существует.
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Показывает сообщение под формой. isError переключает цветовую схему ошибки/успеха.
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
  # РЕГИСТРАЦИЯ: получаем элементы формы по id, указанным в register.html.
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
    // Каждая check-функция возвращает true/false, чтобы submit знал, можно ли отправлять форму.
    // trim убирает пробелы по краям имени.
    const checkName = () => { if (name.value.trim().length < 2) { showError(name, errName, 'Имя должно быть не короче 2 символов'); return false; } clearError(name, errName); return true; };
    const checkEmail = () => { if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); return false; } clearError(email, errEmail); return true; };
    const checkPass = () => { if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); return false; } clearError(pass, errPass); return true; };
    // Повторный пароль сравнивается с первым посимвольно, чтобы исключить опечатку.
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
        if (res.ok) { showMessage(msgBox, 'Успех! Перенаправление на вход...', false); setTimeout(() => { window.location.href = 'login.html'; }, 2000); }
        else { const d = await res.json().catch(() => ({})); showMessage(msgBox, 'Ошибка: ' + (d.detail || res.status), true); }
      } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
    });
  }
  # ВХОД: аналогичная форма на login.html. Сервер вернёт JWT только после проверки пароля.
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const email = document.getElementById('login-email');
    const pass = document.getElementById('login-password');
    const errEmail = document.getElementById('error-login-email');
    const errPass = document.getElementById('error-login-password');
    const msgBox = document.getElementById('login-success');
    const checkEmail = () => { if (!emailPattern.test(email.value.trim())) { showError(email, errEmail, 'Введите корректный email'); return false; } clearError(email, errEmail); return true; };
    const checkPass = () => { if (pass.value.length < 6) { showError(pass, errPass, 'Пароль должен быть не короче 6 символов'); return false; } clearError(pass, errPass); return true; };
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
      } catch (err) { showMessage(msgBox, 'Сервер недоступен', true); }
    });
  }
});

# ЗАГРУЗКА СТРАНИЦЫ ОДНОГО ФИЛЬМА
# id берётся из query-параметра URL, затем запрашивается JSON с сервера.
// --- Страница фильма: ?id= → GET /api/movies/:id ---
document.addEventListener('DOMContentLoaded', async () => {
  const titleEl = document.getElementById('movie-title');
  if (!titleEl) return;
  const movieId = new URLSearchParams(window.location.search).get('id');
  if (!movieId) { setText(titleEl, 'Фильм не найден'); return; }
  try {
    const response = await fetch(`/api/movies/${movieId}`);
    if (!response.ok) throw new Error('not found');
    const movie = await response.json();
    setText(titleEl, movie.title);
    document.title = movie.title || 'Фильм';
    setText(document.getElementById('movie-meta'), `${movie.year || ''} • ${movie.genre || ''}`);
    setText(document.getElementById('movie-description'), movie.description || 'Описание отсутствует');
    setText(document.getElementById('movie-genre'), movie.genre || '—');
    setText(document.getElementById('movie-year'), movie.year != null ? String(movie.year) : '—');
    const poster = document.getElementById('movie-poster');
    if (poster) { poster.src = movie.poster || ''; poster.alt = 'Постер ' + (movie.title || ''); }
    const favBtn = document.getElementById('add-to-favorites');
    if (favBtn) {
      favBtn.dataset.movieId = String(movie.id);
      if (isLoggedIn()) {
        try {
          const favResponse = await fetch('/api/favorites', { headers: getAuthHeaders() });
          if (favResponse.ok) {
            const favorites = await favResponse.json();
            if (favorites.some(f => String(f.id) === String(movie.id))) {
              favBtn.textContent = 'Удалить из избранного';
              favBtn.classList.remove('btn-primary');
              favBtn.classList.add('btn-remove');
            }
          } else if (favResponse.status === 401) logout();
        } catch (e) { console.error(e); }
      }
    }
    // title_en для OMDb; rating из своей БД — fallback в movie.js
    window.currentMovieTitle = movie.title_en || movie.title;
    window.currentMovieDbRating = movie.rating;
    document.dispatchEvent(new Event('movieDataLoaded'));
  } catch (error) {
    console.error(error);
    setText(titleEl, 'Ошибка загрузки фильма');
    setText(document.getElementById('movie-meta'), 'Не удалось получить данные');
  }
});

# СТРАНИЦА ИЗБРАННОГО
# Список персональный, поэтому серверный маршрут вызывается с Bearer-токеном.
// --- Избранное (favorites.html) ---
document.addEventListener('DOMContentLoaded', async () => {
  const favGrid = document.getElementById('favorites-grid');
  if (!favGrid) return;
  const loadingText = document.getElementById('loading-text');
  if (!isLoggedIn()) {
    if (loadingText) {
      loadingText.textContent = '';
      loadingText.appendChild(document.createTextNode('Чтобы увидеть свои списки, пожалуйста, '));
      const link = document.createElement('a');
      link.href = 'login.html';
      link.style.cssText = 'color:#3498db;font-weight:bold;text-decoration:underline';
      link.textContent = 'войдите в аккаунт';
      loadingText.appendChild(link);
      loadingText.appendChild(document.createTextNode('.'));
    }
    return;
  }
  # Внутренняя функция повторной загрузки списка. Она также используется после удаления
  // последней карточки, чтобы показать сообщение о пустом списке.
  async function loadFavorites() {
    try {
      const response = await fetch('/api/favorites', { headers: getAuthHeaders() });
      if (response.status === 401) { logout(); return; }
      if (!response.ok) throw new Error('load');
      const movies = await response.json();
      favGrid.textContent = '';
      if (!movies.length) {
        const p = document.createElement('p');
        p.style.cssText = 'font-size:18px;color:#777;margin-top:20px';
        p.appendChild(document.createTextNode('В вашем списке пока нет фильмов. Перейдите в '));
        const link = document.createElement('a');
        link.href = 'catalog.html';
        link.style.cssText = 'color:#3498db;font-weight:bold;text-decoration:underline';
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
        link.append(img, h3, year, rating);
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'btn-remove';
        removeBtn.style.cssText = 'margin-top:8px;width:100%';
        removeBtn.textContent = 'Удалить из списка';
        removeBtn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          removeBtn.disabled = true;
          try {
            const res = await fetch(`/api/favorites?movie_id=${movie.id}`, { method: 'DELETE', headers: getAuthHeaders() });
            if (res.status === 401) { logout(); return; }
            if (res.ok) { card.remove(); if (!favGrid.querySelector('.movie-card')) loadFavorites(); }
            else removeBtn.disabled = false;
          } catch (e) { removeBtn.disabled = false; }
        });
        card.append(link, removeBtn);
        favGrid.appendChild(card);
      });
    } catch (error) {
      console.error(error);
      if (loadingText) { loadingText.textContent = 'Не удалось загрузить избранное.'; loadingText.style.color = '#e74c3c'; }
    }
  }
  await loadFavorites();
});

# ДОБАВЛЕНИЕ И УДАЛЕНИЕ ФИЛЬМА СО СТРАНИЦЫ ФИЛЬМА
# Класс кнопки отражает текущее состояние: btn-remove означает, что фильм уже в списке.
// --- Кнопка избранного на movie.html (блокируется на время запроса) ---
const favBtn = document.getElementById('add-to-favorites');
if (favBtn) {
  favBtn.addEventListener('click', async () => {
    const statusText = document.getElementById('favorite-status');
    if (!isLoggedIn()) {
      if (statusText) { statusText.textContent = 'Пожалуйста, войдите в аккаунт.'; statusText.style.color = '#e74c3c'; }
      return;
    }
    const movieId = favBtn.dataset.movieId;
    if (!movieId) { if (statusText) statusText.textContent = 'Ошибка: ID фильма не найден.'; return; }
    const isFavorite = favBtn.classList.contains('btn-remove');
    favBtn.disabled = true;
    try {
      if (isFavorite) {
        const response = await fetch(`/api/favorites?movie_id=${movieId}`, { method: 'DELETE', headers: getAuthHeaders() });
        if (response.status === 401) { logout(); return; }
        if (response.ok) {
          favBtn.textContent = 'Добавить в список';
          favBtn.classList.remove('btn-remove');
          favBtn.classList.add('btn-primary');
          if (statusText) { statusText.textContent = 'Удалено из избранного'; statusText.style.color = '#777'; }
        }
      } else {
        if (statusText) { statusText.textContent = 'Отправка...'; statusText.style.color = '#3498db'; }
        const formData = new FormData();
        formData.append('movie_id', movieId);
        const response = await fetch('/api/favorites', { method: 'POST', headers: getAuthHeaders(), body: formData });
        if (response.status === 401) { logout(); return; }
        if (response.ok) {
          favBtn.textContent = 'Удалить из избранного';
          favBtn.classList.remove('btn-primary');
          favBtn.classList.add('btn-remove');
          if (statusText) { statusText.textContent = 'Успешно добавлено в избранное!'; statusText.style.color = '#27ae60'; }
        } else {
          const data = await response.json().catch(() => ({}));
          if (statusText) { statusText.textContent = 'Ошибка: ' + (data.detail || 'Неизвестная ошибка'); statusText.style.color = 'red'; }
        }
      }
    } catch (error) {
      if (statusText) { statusText.textContent = 'Сервер недоступен.'; statusText.style.color = 'red'; }
    } finally {
      favBtn.disabled = false;
    }
  });
}

# ОТПРАВКА ФОРМЫ СМЕНЫ ПАРОЛЯ
# Текущий пароль нужен серверу для подтверждения личности; новый пароль отправляется
# вместе с JWT. После успеха сервер выдаёт новый токен, потому что старые отозваны.
// --- Смена пароля: красное окошко ошибки, «Пароль изменён» при успехе ---
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('change-password-form');
  if (!form) return;
  const msgBox = document.getElementById('change-password-msg');
  // Отдельный вариант сообщения для формы смены пароля: меняет фон, текст и рамку.
  function showPwdMsg(text, isError) {
    if (!msgBox) return;
    msgBox.style.display = 'block';
    msgBox.textContent = text;
    if (isError) {
      msgBox.style.backgroundColor = '#fadbd8';
      msgBox.style.color = '#c0392b';
      msgBox.style.border = '1px solid #f5b7b1';
    } else {
      msgBox.style.backgroundColor = '#d4edda';
      msgBox.style.color = '#155724';
      msgBox.style.border = '1px solid #c3e6cb';
    }
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isLoggedIn()) { showPwdMsg('Нужно войти в аккаунт', true); return; }
    const current = document.getElementById('current-password');
    const next = document.getElementById('new-password');
    const next2 = document.getElementById('new-password2');
    if (!next || next.value.length < 6) { showPwdMsg('Новый пароль должен быть не короче 6 символов', true); return; }
    if (!next2 || next.value !== next2.value) { showPwdMsg('Пароли не совпадают', true); return; }
    const formData = new FormData();
    formData.append('current_password', current ? current.value : '');
    formData.append('new_password', next.value);
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch('/api/change-password', { method: 'POST', headers: getAuthHeaders(), body: formData });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { logout(); return; }
      if (res.ok) {
        if (data.access_token) localStorage.setItem('access_token', data.access_token);
        showPwdMsg('Пароль изменён', false);
        form.reset();
      } else {
        showPwdMsg('Ошибка: ' + (data.detail || res.status), true);
      }
    } catch (err) {
      showPwdMsg('Сервер недоступен', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
});
