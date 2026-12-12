from fastapi import FastAPI, Form, HTTPException, Depends, status, Query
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
from typing import Optional
from dotenv import load_dotenv
import httpx

_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BACKEND_DIR, ".env"))

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError(
        "SECRET_KEY не задан в окружении. "
        "Создайте backend/.env и укажите SECRET_KEY=... "
        "(см. backend/.env.example). Приложение не стартует без ключа."
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

security = HTTPBearer(auto_error=False)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

init_db()


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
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
        token_version: int = int(payload.get("tv", 0))
        if user_id is None:
            raise HTTPException(status_code=401, detail="Неверный токен")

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
        if int(row["token_version"] or 0) != token_version:
            raise HTTPException(
                status_code=401,
                detail="Токен больше недействителен (пароль был изменён)",
            )

        return {"id": int(row["id"]), "name": row["name"]}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Токен недействителен или истёк",
            headers={"WWW-Authenticate": "Bearer"},
        )


def normalize_email(email: str) -> str:
    return (email or "").strip().lower()


def validate_password(password: str) -> None:
    if not password or len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Пароль должен быть не короче 6 символов",
        )


BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

app.mount("/images", StaticFiles(directory=os.path.join(BASE_DIR, "images")), name="images")


@app.api_route("/", methods=["GET", "HEAD"])
def read_index():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))


@app.api_route("/{page}.html", methods=["GET", "HEAD"])
def read_page(page: str):
    file_path = os.path.join(BASE_DIR, f"{page}.html")
    if os.path.exists(file_path):
        return FileResponse(file_path)
    raise HTTPException(status_code=404, detail="Страница не найдена")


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


@app.get("/api/config")
def get_public_config():
    return {
        "yandex_maps_api_key": os.getenv("YANDEX_MAPS_API_KEY", ""),
    }


@app.get("/api/movies")
def get_movies(
    search: Optional[str] = Query(None),
    genre: Optional[str] = Query(None),
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    rating_from: Optional[float] = None,
    rating_to: Optional[float] = None,
    sort: Optional[str] = Query("default"),
    page: int = Query(1, ge=1),
    per_page: int = Query(12, ge=1, le=100),
):
    conn = get_db()
    cursor = conn.cursor()

    where = []
    params: list = []

    if search:
        q = f"%{search.strip().lower()}%"
        where.append(
            "(LOWER(title) LIKE ? OR LOWER(COALESCE(title_en, '')) LIKE ? "
            "OR LOWER(COALESCE(description, '')) LIKE ?)"
        )
        params.extend([q, q, q])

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

    order_map = {
        "rating-desc": "rating DESC, id ASC",
        "rating-asc": "rating ASC, id ASC",
        "year-desc": "year DESC, id ASC",
        "year-asc": "year ASC, id ASC",
        "default": "id ASC",
    }
    order_sql = order_map.get(sort or "default", "id ASC")

    cursor.execute(f"SELECT COUNT(*) FROM movies{where_sql}", params)
    total = cursor.fetchone()[0]

    offset = (page - 1) * per_page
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


@app.get("/api/omdb-rating")
async def omdb_rating(title: str = Query(..., min_length=1)):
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
        return {"found": False, "imdbRating": None, "imdbVotes": None}

    return {
        "found": True,
        "imdbRating": data.get("imdbRating"),
        "imdbVotes": data.get("imdbVotes"),
    }


@app.post("/api/register")
def register(name: str = Form(...), email: str = Form(...), password: str = Form(...)):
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

    password_hash = pwd_context.hash(password)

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


@app.post("/api/login")
def login(email: str = Form(...), password: str = Form(...)):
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


@app.post("/api/change-password")
def change_password(
    current_password: str = Form(...),
    new_password: str = Form(...),
    current_user: dict = Depends(get_current_user),
):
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
    new_version = int(row["token_version"] or 0) + 1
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
        "message": "Пароль изменён. Все предыдущие сессии завершены.",
        "access_token": access_token,
        "token_type": "bearer",
    }


@app.get("/api/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {"id": current_user["id"], "name": current_user["name"]}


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
            (user_id, movie_id),
        )
        conn.commit()
        return {"message": "Фильм добавлен в избранное!"}
    except sqlite3.IntegrityError:
        return {"message": "Фильм уже в избранном"}
    except Exception:
        raise HTTPException(status_code=500, detail="Ошибка базы данных")
    finally:
        conn.close()


@app.get("/api/favorites")
def get_favorites(current_user: dict = Depends(get_current_user)):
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
        (user_id, movie_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Фильм удален из избранного"}


@app.post("/api/contact")
def submit_contact(
    name: str = Form(...),
    email: str = Form(...),
    message: str = Form(...),
):
    name = (name or "").strip()
    email = normalize_email(email)
    message = (message or "").strip()

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Укажите имя")
    if "@" not in email or "." not in email:
        raise HTTPException(status_code=400, detail="Укажите корректный email")
    if len(message) < 5:
        raise HTTPException(status_code=400, detail="Сообщение слишком короткое")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO contact_requests (name, email, message) VALUES (?, ?, ?)",
        (name, email, message),
    )
    conn.commit()
    conn.close()
    return {"message": "Заявка отправлена. Спасибо!"}
