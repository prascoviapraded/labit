from fastapi import FastAPI, Form, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from backend.database import get_db, init_db
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
import os
import sqlite3
from dotenv import load_dotenv

load_dotenv()

# ==========================================
# JWT НАСТРОЙКИ
# ==========================================
SECRET_KEY = os.getenv("SECRET_KEY", "absolute-cinema-secret-key-change-me-in-production-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 дней

security = HTTPBearer(auto_error=False)

app = FastAPI()

# Разрешаем CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Настройка хеширования
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Инициализация БД
init_db()


# ==========================================
# JWT ХЕЛПЕРЫ
# ==========================================
def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """Достаёт пользователя из JWT. Если токена нет или он битый — 401."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int | None = payload.get("sub")
        name: str | None = payload.get("name")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Неверный токен")
        return {"id": int(user_id), "name": name}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Токен недействителен или истёк",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_optional_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """То же самое, но не падает, если токена нет (для публичных мест)."""
    if credentials is None:
        return None
    try:
        return get_current_user(credentials)
    except HTTPException:
        return None


# ==========================================
# РАЗДАЧА СТАТИЧЕСКИХ ФАЙЛОВ (САЙТА)
# ==========================================
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Картинки
app.mount("/images", StaticFiles(directory=os.path.join(BASE_DIR, "images")), name="images")

# Главная страница
@app.api_route("/", methods=["GET", "HEAD"])
def read_index():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))

# Остальные HTML страницы
@app.api_route("/{page}.html", methods=["GET", "HEAD"])
def read_page(page: str):
    file_path = os.path.join(BASE_DIR, f"{page}.html")
    if os.path.exists(file_path):
        return FileResponse(file_path)
    raise HTTPException(status_code=404, detail="Страница не найдена")

# CSS и JS
@app.api_route("/style.css", methods=["GET", "HEAD"])
def read_css():
    return FileResponse(os.path.join(BASE_DIR, "style.css"))

@app.api_route("/api.js", methods=["GET", "HEAD"])
def read_apijs():
    return FileResponse(os.path.join(BASE_DIR, "api.js"))

@app.api_route("/movie.js", methods=["GET", "HEAD"])
def read_moviejs():
    return FileResponse(os.path.join(BASE_DIR, "movie.js"))

@app.api_route("/catalog.js", methods=["GET", "HEAD"])
def read_catalogjs():
    return FileResponse(os.path.join(BASE_DIR, "catalog.js"))


# ==========================================
# ОБРАБОТЧИКИ API
# ==========================================

# 1. Список всех фильмов
@app.get("/api/movies")
def get_movies():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM movies")
    movies = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return movies


# 2. Один фильм по ID
@app.get("/api/movies/{movie_id}")
def get_movie(movie_id: int):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM movies WHERE id = ?", (movie_id,))
    movie = cursor.fetchone()
    conn.close()
    if not movie:
        raise HTTPException(status_code=404, detail="Фильм не найден")
    return dict(movie)


# 3. Регистрация
@app.post("/api/register")
def register(name: str = Form(...), email: str = Form(...), password: str = Form(...)):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Пользователь с таким email уже существует")

    password_hash = pwd_context.hash(password)

    try:
        cursor.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (name, email, password_hash)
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


# 4. Вход — теперь возвращает JWT
@app.post("/api/login")
def login(email: str = Form(...), password: str = Form(...)):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, password_hash FROM users WHERE email = ?", (email,))
    user = cursor.fetchone()
    conn.close()

    if not user:
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    if not pwd_context.verify(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")

    access_token = create_access_token(
        data={"sub": str(user["id"]), "name": user["name"]}
    )

    return {
        "message": "Вход выполнен!",
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user["id"],
        "name": user["name"],
    }


# 5. Текущий пользователь (проверка сессии)
@app.get("/api/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {
        "id": current_user["id"],
        "name": current_user["name"],
    }


# 6. Добавление в избранное (только по JWT)
@app.post("/api/favorites")
def add_to_favorites(
    movie_id: int = Form(...),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO favorites (user_id, movie_id) VALUES (?, ?)",
            (user_id, movie_id)
        )
        conn.commit()
        return {"message": "Фильм добавлен в избранное!"}
    except sqlite3.IntegrityError:
        return {"message": "Фильм уже в избранном"}
    except Exception:
        raise HTTPException(status_code=500, detail="Ошибка базы данных")
    finally:
        conn.close()


# 7. Получение избранных фильмов (только своих)
@app.get("/api/favorites")
def get_favorites(current_user: dict = Depends(get_current_user)):
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT m.* FROM movies m
        JOIN favorites f ON m.id = f.movie_id
        WHERE f.user_id = ?
    """, (user_id,))
    favorites = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return favorites


# 8. Удаление из избранного
@app.delete("/api/favorites")
def remove_from_favorites(
    movie_id: int,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["id"]
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM favorites WHERE user_id = ? AND movie_id = ?",
        (user_id, movie_id)
    )
    conn.commit()
    conn.close()
    return {"message": "Фильм удален из избранного"}