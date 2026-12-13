# -*- coding: utf-8 -*-
"""
backend/main.py
---------------
Точка входа FastAPI-приложения Absolute Cinema.
- Раздаёт HTML/CSS/JS и картинки
- REST API: фильмы, регистрация/вход, JWT, избранное, смена пароля, OMDb-прокси
Запуск из корня проекта:
  uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
"""

# --- Импорты FastAPI и инфраструктуры ---
from fastapi import FastAPI, Form, HTTPException, Depends, status, Query  # маршруты, формы, ошибки, зависимости
from fastapi.middleware.cors import CORSMiddleware  # разрет запросов с других origin (на всякий случай)
from fastapi.staticfiles import StaticFiles  # раздача папки images/
from fastapi.responses import FileResponse  # отдать один HTML/CSS/JS файл
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials  # заголовок Authorization: Bearer

# Наша БД
from backend.database import get_db, init_db

# Пароли
from passlib.context import CryptContext  # bcrypt через passlib

# JWT
from jose import JWTError, jwt  # encode/decode токенов

# Время жизни токена
from datetime import datetime, timedelta, timezone

# Система и типы
import os  # env и пути
import sqlite3  # IntegrityError при дубликатах
from typing import Optional  # необязательные query-параметры

# Секреты из .env
from dotenv import load_dotenv

# HTTP-клиент к OMDb
import httpx

# ---------------------------------------------------------------------------
# Загрузка переменных окружения из backend/.env (рядом с этим файлом)
# ---------------------------------------------------------------------------
_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))  # каталог backend/
load_dotenv(os.path.join(_BACKEND_DIR, ".env"))  # читаем SECRET_KEY, OMDB_*, YANDEX_*

# SECRET_KEY обязателен: без него JWT нельзя безопасно подписывать
SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    # Падаем при старте, а не с «тихим» дефолтом из кода (требование безопасности)
    raise RuntimeError(
        "SECRET_KEY не задан в окружении. "
        "Создайте backend/.env и укажите SECRET_KEY=... "
        "(см. backend/.env.example). Приложение не стартует без ключа."
    )

ALGORITHM = "HS256"  # алгоритм подписи JWT
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 часа жизни access-токена

# Схема: ждать заголовок Authorization: Bearer <token> (auto_error=False — сами отдаём 401)
security = HTTPBearer(auto_error=False)

# Экземпляр приложения
app = FastAPI()

# CORS: разрешаем любые origin (учебный проект; в проде список сужают)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Контекст хеширования паролей (bcrypt)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Создать таблицы и сиды при старте модуля
init_db()


# ФУНКЦИЯ СОЗДАНИЯ JWT
# JWT — подписанный токен из трёх частей: заголовок, полезная нагрузка и подпись.
# data содержит claims (например sub — id пользователя); exp добавляет срок действия.
# Функция возвращает строку, которую фронтенд затем отправляет в Authorization: Bearer.
def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    """Собрать JWT: копия data + поле exp, подпись SECRET_KEY."""
    to_encode = data.copy()  # не портим исходный dict
    # Момент истечения (UTC)
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})  # стандартное claim JWT
    # Вернуть компактную строку токена
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


# ПРОВЕРКА АВТОРИЗАЦИИ ДЛЯ ЗАЩИЩЁННЫХ МАРШРУТОВ
# Depends(security) просит FastAPI извлечь Bearer-токен из HTTP-заголовка.
# Проверяем не только криптографическую подпись и срок действия, но и наличие
# пользователя в SQLite, а также token_version. Это позволяет отзывать старые токены.
def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """
    Зависимость FastAPI: достать пользователя из Bearer-токена.
    Проверяет подпись, exp и token_version (tv) против БД.
    """
    if credentials is None:
        # Нет заголовка Authorization
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials  # сама строка JWT
    try:
        # Декодируем и проверяем подпись + exp
        # decode проверяет подпись токена и стандартный claim exp (срок действия).
        # При ошибке библиотека выбрасывает JWTError, обработанный ниже как HTTP 401.
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int | None = payload.get("sub")  # id пользователя (строкой в JWT)
        name: str | None = payload.get("name")
        token_version: int = int(payload.get("tv", 0))  # версия из токена
        if user_id is None:
            raise HTTPException(status_code=401, detail="Неверный токен")

        # Сверяем с БД: пользователь существует и tv совпадает
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, name, token_version FROM users WHERE id = ?",
            (int(user_id),),
        )
        row = cursor.fetchone()
        conn.close()

        if not row:
            raise HTTPException(status_code=401, detail="Пользователь не найден")
        # После смены пароля token_version в БД больше — старый JWT отвергаем
        if int(row["token_version"] or 0) != token_version:
            raise HTTPException(
                status_code=401,
                detail="Токен больше недействителен (пароль был изменён)",
            )

        return {"id": int(row["id"]), "name": row["name"]}
    except JWTError:
        # Подпись неверна, токен битый или истёк exp
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Токен недействителен или истёк",
            headers={"WWW-Authenticate": "Bearer"},
        )


# Единый формат email нужен, чтобы User@Example.com и user@example.com
# считались одним адресом и не обходили проверку уникальности.
def normalize_email(email: str) -> str:
    """Обрезать пробелы и привести email к нижнему регистру (единый вид в БД)."""
    return (email or "").strip().lower()


# Серверная проверка обязательна даже при наличии проверки в браузере:
# клиентскую проверку можно обойти, отправив запрос напрямую.
def validate_password(password: str) -> None:
    """Пароль короче 6 символов — 400 (требование по ТЗ)."""
    if not password or len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Пароль должен быть не короче 6 символов",
        )


# Корень репозитория (на уровень выше backend/) — отсюда отдаём HTML/CSS/JS
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Статика: /images/... → папка images/ в корне проекта
app.mount("/images", StaticFiles(directory=os.path.join(BASE_DIR, "images")), name="images")


# HTTP-МАРШРУТЫ ДЛЯ СТРАНИЦ И СТАТИЧЕСКИХ ФАЙЛОВ
# GET получает содержимое; HEAD запрашивает только заголовки без тела ответа.
# FileResponse передаёт файл браузеру, не встраивая его содержимое в Python-код.
@app.api_route("/", methods=["GET", "HEAD"])
def read_index():
    """Главная страница сайта."""
    return FileResponse(os.path.join(BASE_DIR, "index.html"))


@app.api_route("/{page}.html", methods=["GET", "HEAD"])
def read_page(page: str):
    """Любая страница вида /catalog.html, /login.html и т.д."""
    file_path = os.path.join(BASE_DIR, f"{page}.html")
    if os.path.exists(file_path):
        return FileResponse(file_path)
    raise HTTPException(status_code=404, detail="Страница не найдена")


@app.api_route("/style.css", methods=["GET", "HEAD"])
def read_css():
    """Общий файл стилей."""
    return FileResponse(os.path.join(BASE_DIR, "style.css"))


@app.api_route("/api.js", methods=["GET", "HEAD"])
def read_apijs():
    """Общий фронтовый скрипт (JWT, шапка, избранное, формы)."""
    return FileResponse(os.path.join(BASE_DIR, "api.js"))


@app.api_route("/movie.js", methods=["GET", "HEAD"])
def read_moviejs():
    """Скрипт страницы фильма (рейтинг OMDb)."""
    return FileResponse(os.path.join(BASE_DIR, "movie.js"))


@app.api_route("/catalog.js", methods=["GET", "HEAD"])
def read_catalogjs():
    """Скрипт каталога (фильтры, URL, пагинация)."""
    return FileResponse(os.path.join(BASE_DIR, "catalog.js"))


# ПУБЛИЧНАЯ КОНФИГУРАЦИЯ ФРОНТЕНДА
# Отдаём только ключ Яндекс.Карт. Секреты JWT и OMDb здесь намеренно не выдаются.
@app.get("/api/config")
def get_public_config():
    """Публичные настройки для фронта (ключ карт без секретов в HTML)."""
    return {
        "yandex_maps_api_key": os.getenv("YANDEX_MAPS_API_KEY", ""),
    }


# API КАТАЛОГА: ФИЛЬТРАЦИЯ + СОРТИРОВКА + ПАГИНАЦИЯ
# Query описывает параметры URL. ge/le задают допустимые границы чисел.
# SQL WHERE и параметры строятся отдельно: значения передаются через ?,
# а не вставляются в SQL строкой. Это защищает значения фильтров от SQL-инъекций.
@app.get("/api/movies")
def get_movies(
    search: Optional[str] = Query(None),       # поиск по title / title_en / description
    genre: Optional[str] = Query(None),        # жанры через запятую
    year_from: Optional[int] = None,           # год от
    year_to: Optional[int] = None,             # год до
    rating_from: Optional[float] = None,       # рейтинг от
    rating_to: Optional[float] = None,         # рейтинг до
    sort: Optional[str] = Query("default"),    # default | rating-desc | ...
    page: int = Query(1, ge=1),                # номер страницы пагинации
    per_page: int = Query(12, ge=1, le=100),   # размер страницы
):
    """Список фильмов с фильтрами, сортировкой и серверной пагинацией."""
    conn = get_db()
    cursor = conn.cursor()

    # WHERE собирается из фиксированных SQL-фрагментов, а пользовательские значения
    # передаются отдельно через params. Это принципиально для защиты от SQL-инъекций.
    where = []   # куски SQL после WHERE
    params: list = []  # значения для плейсхолдеров ?

    # Поиск без учёта регистра по трём полям
    if search:
        q = f"%{search.strip().lower()}%"
        where.append(
            "(LOWER(title) LIKE ? OR LOWER(COALESCE(title_en, '')) LIKE ? "
            "OR LOWER(COALESCE(description, '')) LIKE ?)"
        )
        params.extend([q, q, q])

    # Несколько жанров: genre=comedy,drama
    if genre:
        genres = [g.strip() for g in genre.split(",") if g.strip()]
        if genres:
            placeholders = ",".join("?" * len(genres))
            where.append(f"genre IN ({placeholders})")
            params.extend(genres)

    if year_from is not None:
        where.append("year >= ?")
        params.append(year_from)
    if year_to is not None:
        where.append("year <= ?")
        params.append(year_to)
    if rating_from is not None:
        where.append("rating >= ?")
        params.append(rating_from)
    if rating_to is not None:
        where.append("rating <= ?")
        params.append(rating_to)

    where_sql = (" WHERE " + " AND ".join(where)) if where else ""

    # Сортировка; default = исходный порядок по id (важно для кнопки «Сброс»)
    # Клиент передаёт короткий ключ сортировки, а сервер выбирает один из заранее
    # разрешённых SQL-фрагментов. Произвольный текст из URL в ORDER BY не вставляется.
    order_map = {
        "rating-desc": "rating DESC, id ASC",
        "rating-asc": "rating ASC, id ASC",
        "year-desc": "year DESC, id ASC",
        "year-asc": "year ASC, id ASC",
        "default": "id ASC",
    }
    order_sql = order_map.get(sort or "default", "id ASC")

    # Сколько всего строк подходит под фильтр (для pages)
    cursor.execute(f"SELECT COUNT(*) FROM movies{where_sql}", params)
    total = cursor.fetchone()[0]

    # OFFSET — число записей, которые нужно пропустить перед текущей страницей.
    # При per_page=12 страница 1 начинается с нулевого смещения, страница 2 — с 12.
    offset = (page - 1) * per_page  # сдвиг для LIMIT/OFFSET
    cursor.execute(
        f"SELECT * FROM movies{where_sql} ORDER BY {order_sql} LIMIT ? OFFSET ?",
        params + [per_page, offset],
    )
    items = [dict(row) for row in cursor.fetchall()]
    conn.close()

    pages = max(1, (total + per_page - 1) // per_page) if total else 1
    return {
        "items": items,
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": pages,
    }


# API ОДНОГО ФИЛЬМА
# {movie_id} — path-параметр из URL. FastAPI преобразует его в int и проверяет тип.
# Если строки с таким id нет, возвращаем HTTP 404, а не пустой успешный ответ.
@app.get("/api/movies/{movie_id}")
def get_movie(movie_id: int):
    """Один фильм по числовому id (страница movie.html?id=...)."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM movies WHERE id = ?", (movie_id,))
    movie = cursor.fetchone()
    conn.close()
    if not movie:
        raise HTTPException(status_code=404, detail="Фильм не найден")
    return dict(movie)


# ПРОКСИ РЕЙТИНГА OMDb
# Браузер обращается к нашему серверу, а сервер — к внешнему OMDb.
# API-ключ хранится только в окружении backend и не попадает в JavaScript.
# async/await и httpx.AsyncClient позволяют выполнять сетевой запрос асинхронно.
@app.get("/api/omdb-rating")
async def omdb_rating(title: str = Query(..., min_length=1)):
    """
    Прокси к OMDb: ключ только на сервере (не светим во фронте).
    Фронт передаёт английское/любое название из title_en || title.
    """
    api_key = os.getenv("OMDB_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="OMDb не настроен")

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://www.omdbapi.com/",
                params={"t": title, "apikey": api_key},
            )
            data = resp.json()
    except Exception:
        raise HTTPException(status_code=502, detail="Не удалось обратиться к OMDb")

    if data.get("Response") == "False":
        # Фильм в OMDb не найден — фронт покажет рейтинг из нашей БД
        return {"found": False, "imdbRating": None, "imdbVotes": None}

    return {
        "found": True,
        "imdbRating": data.get("imdbRating"),
        "imdbVotes": data.get("imdbVotes"),
    }


# РЕГИСТРАЦИЯ НОВОГО ПОЛЬЗОВАТЕЛЯ
# Form(...) означает, что поля приходят как form-data, а не JSON.
# Перед записью нормализуем email, проверяем имя и пароль, затем хешируем пароль bcrypt.
# В БД записываем password_hash: исходный пароль не сохраняется.
@app.post("/api/register")
def register(name: str = Form(...), email: str = Form(...), password: str = Form(...)):
    """Регистрация: нормализуем email, проверяем пароль, пишем bcrypt-хеш."""
    email = normalize_email(email)
    name = (name or "").strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Имя должно быть не короче 2 символов")
    validate_password(password)

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Пользователь с таким email уже существует")

    # hash запускает bcrypt и возвращает хеш с солью и параметрами алгоритма.
    # В таблицу users попадает только хеш, исходный пароль не сохраняется.
    password_hash = pwd_context.hash(password)  # необратимый хеш

    try:
        cursor.execute(
            "INSERT INTO users (name, email, password_hash, token_version) VALUES (?, ?, ?, 0)",
            (name, email, password_hash),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=400, detail="Этот email уже занят")
    except Exception:
        conn.close()
        raise HTTPException(status_code=500, detail="Ошибка базы данных")

    conn.close()
    return {"message": "Регистрация успешна!"}


# АУТЕНТИФИКАЦИЯ (ВХОД)
# Ищем пользователя по нормализованному email и сверяем пароль с bcrypt-хешем.
# При успехе выдаём JWT. Поле sub идентифицирует пользователя, tv позволяет отзывать токены.
@app.post("/api/login")
def login(email: str = Form(...), password: str = Form(...)):
    """Вход: проверка хеша и выдача JWT с текущим token_version."""
    email = normalize_email(email)
    validate_password(password)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, name, password_hash, token_version FROM users WHERE email = ?",
        (email,),
    )
    user = cursor.fetchone()
    conn.close()

    if not user:
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    # verify проверяет введённый пароль относительно сохранённого bcrypt-хеша.
    # Сервер не расшифровывает хеш, потому что хеширование пароля необратимо.
    if not pwd_context.verify(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")

    access_token = create_access_token(
        data={
            "sub": str(user["id"]),
            "name": user["name"],
            "tv": int(user["token_version"] or 0),
        }
    )

    return {
        "message": "Вход выполнен!",
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user["id"],
        "name": user["name"],
        "expires_in_minutes": ACCESS_TOKEN_EXPIRE_MINUTES,
    }


# СМЕНА ПАРОЛЯ И ОТЗЫВ ПРЕДЫДУЩИХ СЕССИЙ
# Depends(get_current_user) запрещает менять пароль анонимно.
# После проверки старого пароля создаём новый bcrypt-хеш и увеличиваем token_version.
# Все ранее выданные JWT сохраняют старую версию и перестают проходить get_current_user.
@app.post("/api/change-password")
def change_password(
    current_password: str = Form(...),
    new_password: str = Form(...),
    current_user: dict = Depends(get_current_user),
):
    """
    Смена пароля: проверка текущего, новый хеш, token_version += 1,
    новый JWT (старые сессии перестают приниматься).
    """
    validate_password(new_password)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT password_hash, token_version FROM users WHERE id = ?",
        (current_user["id"],),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    if not pwd_context.verify(current_password, row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=400, detail="Неверный текущий пароль")

    new_hash = pwd_context.hash(new_password)
    new_version = int(row["token_version"] or 0) + 1  # инвалидация старых JWT
    cursor.execute(
        "UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?",
        (new_hash, new_version, current_user["id"]),
    )
    conn.commit()
    conn.close()

    access_token = create_access_token(
        data={
            "sub": str(current_user["id"]),
            "name": current_user["name"],
            "tv": new_version,
        }
    )
    return {
        "message": "Пароль изменён",
        "access_token": access_token,
        "token_type": "bearer",
    }


# ПРОВЕРКА ТЕКУЩЕЙ СЕССИИ
# Сам маршрут короткий: основная проверка уже выполнена зависимостью get_current_user.
@app.get("/api/me")
def get_me(current_user: dict = Depends(get_current_user)):
    """Текущий пользователь по валидному JWT (проверка «я ещё залогинен»)."""
    return {"id": current_user["id"], "name": current_user["name"]}


# ДОБАВЛЕНИЕ В ИЗБРАННОЕ
# user_id берём из проверенного токена, а не доверяем id, присланному браузером.
# Составной ключ таблицы favorites не допускает повторную пару пользователь/фильм.
@app.post("/api/favorites")
def add_to_favorites(
    movie_id: int = Form(...),
    current_user: dict = Depends(get_current_user),
):
    """Добавить фильм в избранное текущего пользователя."""
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO favorites (user_id, movie_id) VALUES (?, ?)",
            (user_id, movie_id),
        )
        conn.commit()
        return {"message": "Фильм добавлен в избранное!"}
    except sqlite3.IntegrityError:
        # Уже есть пара (user_id, movie_id)
        return {"message": "Фильм уже в избранном"}
    except Exception:
        raise HTTPException(status_code=500, detail="Ошибка базы данных")
    finally:
        conn.close()


# ПОЛУЧЕНИЕ ИЗБРАННОГО ПОЛЬЗОВАТЕЛЯ
# JOIN соединяет favorites с movies: в ответе возвращаются полные данные фильмов,
# но только тех, чьи связи в favorites принадлежат текущему авторизованному user_id.
@app.get("/api/favorites")
def get_favorites(current_user: dict = Depends(get_current_user)):
    """Список фильмов из избранного с полями из movies."""
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT m.* FROM movies m
        JOIN favorites f ON m.id = f.movie_id
        WHERE f.user_id = ?
        ORDER BY m.id
        """,
        (user_id,),
    )
    favorites = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return favorites


# УДАЛЕНИЕ ИЗ ИЗБРАННОГО
# Удаляем только запись с одновременно совпавшими user_id и movie_id.
# Это не удаляет сам фильм из каталога, только связь с конкретным пользователем.
@app.delete("/api/favorites")
def remove_from_favorites(
    movie_id: int,
    current_user: dict = Depends(get_current_user),
):
    """Убрать фильм из избранного (?movie_id=)."""
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM favorites WHERE user_id = ? AND movie_id = ?",
        (user_id, movie_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Фильм удален из избранного"}
