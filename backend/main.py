from fastapi import FastAPI, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from backend.database import get_db, init_db
from passlib.context import CryptContext
import os
import sqlite3
from dotenv import load_dotenv

load_dotenv()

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

# 3. Регистрация (БЕЗ ПАДЕНИЙ)
@app.post("/api/register")
def register(name: str = Form(...), email: str = Form(...), password: str = Form(...)):
    conn = get_db()
    cursor = conn.cursor()
    
    # Проверяем, есть ли уже такой email
    cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Пользователь с таким email уже существует")
    
    # ХЕШИРУЕМ пароль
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
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail="Ошибка базы данных")
    
    conn.close()
    return {"message": "Регистрация успешна!"}

# 4. Вход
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
    return {"message": "Вход выполнен!", "user_id": user["id"], "name": user["name"]}

# 5. Добавление в избранное
@app.post("/api/favorites")
def add_to_favorites(user_id: int = Form(...), movie_id: int = Form(...)):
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
    except Exception as e:
        raise HTTPException(status_code=500, detail="Ошибка базы данных")
    finally:
        conn.close()

# 6. Получение избранных фильмов
@app.get("/api/favorites/{user_id}")
def get_favorites(user_id: int):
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

# 7. Удаление из избранного
@app.delete("/api/favorites")
def remove_from_favorites(user_id: int, movie_id: int):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM favorites WHERE user_id = ? AND movie_id = ?",
        (user_id, movie_id)
    )
    conn.commit()
    conn.close()
    return {"message": "Фильм удален из избранного"}