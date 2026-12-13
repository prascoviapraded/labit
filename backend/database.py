# -*- coding: utf-8 -*-
"""
backend/database.py
--------------------
Работа с SQLite: путь к файлу БД, подключение, создание таблиц, начальные фильмы.
Вызывается из backend/main.py при старте приложения (init_db).
"""

# Стандартная библиотека: пути к файлам на диске
import os
# Драйвер встроенной БД SQLite
import sqlite3

# ---------------------------------------------------------------------------
# Путь к файлу movies.db
# ---------------------------------------------------------------------------
# Папка, где лежит ЭТОТ файл (всегда .../backend), независимо от cwd при запуске
_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# Путь по умолчанию: backend/movies.db рядом с database.py
_DEFAULT_DB = os.path.join(_BASE_DIR, "movies.db")
# Можно переопределить переменной окружения DATABASE_URL; иначе берём _DEFAULT_DB
DATABASE_URL = os.getenv("DATABASE_URL") or _DEFAULT_DB

# Если путь относительный (не начинается с / или диска) — считаем его от backend/
if DATABASE_URL and not os.path.isabs(DATABASE_URL):
    # Склеиваем backend/ + относительный путь → один абсолютный путь к файлу БД
    DATABASE_URL = os.path.join(_BASE_DIR, DATABASE_URL)


def get_db():
    """
    Открыть соединение с SQLite.
    row_factory=Row — строки как словари: row["title"] вместо row[0].
    PRAGMA foreign_keys=ON — включить внешние ключи (иначе SQLite их игнорирует).
    """
    # Создаём (или открываем) файл БД по DATABASE_URL
    conn = sqlite3.connect(DATABASE_URL)
    # Доступ к колонкам по имени
    conn.row_factory = sqlite3.Row
    # Без этого ON DELETE CASCADE и FOREIGN KEY не работают
    conn.execute("PRAGMA foreign_keys = ON")
    # Возвращаем живое соединение вызывающему коду (его нужно потом close())
    return conn


def init_db():
    """
    Создать таблицы, если их ещё нет, и один раз заполнить каталог фильмов.
    Вызывается при импорте/старте main.py.
    """
    # Получаем соединение
    conn = get_db()
    # Курсор для SQL-команд
    cursor = conn.cursor()

    # ----- Таблица пользователей -----
    # id — автоинкремент; email уникален; password_hash — bcrypt; token_version — инвалидация JWT
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 0
    )
    """)

    # Миграция для старых БД, созданных до поля token_version
    cursor.execute("PRAGMA table_info(users)")  # список колонок таблицы users
    columns = {row["name"] for row in cursor.fetchall()}  # множество имён колонок
    if "token_version" not in columns:
        # Добавляем колонку со значением 0 для всех существующих пользователей
        cursor.execute(
            "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0"
        )

    # ----- Таблица фильмов -----
    # title_en нужен для запроса к OMDb (латиница); rating — свой рейтинг в каталоге
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS movies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        title_en TEXT,
        year INTEGER,
        rating REAL,
        genre TEXT,
        poster TEXT,
        description TEXT
    )
    """)

    # ----- Избранное: связь пользователь ↔ фильм -----
    # Составной PRIMARY KEY — один фильм один раз в списке у пользователя
    # ON DELETE CASCADE — при удалении user/movie строки favorites тоже удаляются
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS favorites (
        user_id INTEGER,
        movie_id INTEGER,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (movie_id) REFERENCES movies (id) ON DELETE CASCADE,
        PRIMARY KEY (user_id, movie_id)
    )
    """)

    # Сохраняем создание таблиц на диск
    conn.commit()

    # ----- Начальное наполнение каталога, только если таблица пустая -----
    cursor.execute("SELECT COUNT(*) FROM movies")
    if cursor.fetchone()[0] == 0:
        # Кортежи: (русское название, английское, год, рейтинг, жанр, постер, описание)
        movies_data = [
            ("Дюна: Часть вторая", "Dune: Part Two", 2024, 8.2, "fantasy", "images/poster1.jpg",
             "Пол Атрейдес объединяется с фременами, чтобы отомстить заговорщикам, уничтожившим его семью, и предотвратить ужасное будущее."),
            ("Интерстеллар", "Interstellar", 2014, 8.6, "fantasy", "images/poster2.jpg",
             "Группа исследователей отправляется в путешествие сквозь червоточину, чтобы найти новый дом для человечества."),
            ("Начало", "Inception", 2010, 8.8, "fantasy", "images/poster3.jpg",
             "Вор, крадущий секреты из снов, получает задание внедрить идею в разум человека, что считается невозможным."),
            ("Большой куш", "Snatch", 2000, 8.8, "comedy", "images/poster4.jpg",
             "Криминальная комедия о краже бриллианта, подпольных боях и множестве колоритных персонажей."),
            ("Гарри Поттер и философский камень", "Harry Potter and the Sorcerer's Stone", 2001, 7.9, "fantasy", "images/poster5.jpg",
             "Мальчик узнает, что он волшебник, и отправляется в школу магии Хогвартс, где его ждут приключения."),
            ("Сталкер", "Stalker", 1979, 8.2, "drama", "images/poster6.jpg",
             "Проводник ведет двух людей через Зону к комнате, исполняющей самые сокровенные желания."),
            ("Моя собака Идиот", "My Dog Tulip", 2024, 7.5, "drama", "images/poster7.jpg",
             "История о невероятной дружбе между человеком и его собакой."),
            ("Великая красота", "The Great Beauty", 2013, 7.8, "drama", "images/poster8.jpg",
             "Журналист, разочаровавшийся в жизни, ищет красоту в шумном Риме."),
            ("Ждун", "The Wait", 2024, 7.2, "comedy", "images/poster9.jpg",
             "Забавная история о загадочном существе, которое просто ждет."),
            ("Шрек", "Shrek", 2001, 8.4, "cartoon", "images/poster10.jpg",
             "Огр отправляется в путешествие, чтобы спасти принцессу и вернуть свое болото."),
            ("Твин Пикс", "Twin Peaks", 1990, 8.8, "thriller", "images/poster11.jpg",
             "Агент ФБР расследует загадочное убийство девушки в маленьком городке."),
            ("Борат", "Borat", 2006, 7.4, "comedy", "images/poster12.jpg",
             "Казахстанский журналист отправляется в США, чтобы снять документальный фильм."),
            ("Али Джи в парламенте", "Ali G Indahouse", 2002, 7.1, "comedy", "images/poster13.jpg",
             "Комедия о том, как рэпер случайно попадает в парламент."),
            ("Счастливые дни", "Happy Days", 1999, 7.6, "drama", "images/poster14.jpg",
             "Трогательная драма о поиске счастья в повседневной жизни."),
        ]
        # Вставляем все строки одним пакетным запросом
        cursor.executemany(
            "INSERT INTO movies (title, title_en, year, rating, genre, poster, description) VALUES (?, ?, ?, ?, ?, ?, ?)",
            movies_data,
        )
        # Фиксируем вставки фильмов
        conn.commit()

    # Закрываем соединение после инициализации
    conn.close()
