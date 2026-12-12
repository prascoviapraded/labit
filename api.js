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
        .replace(/&/g, '&')
        .replace(/"/g, '"')
        .replace(/</g, '<')
        .replace(/>/g, '>');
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
