import sqlite3

# Файл базы данных будет создан автоматически в папке backend
DATABASE_URL = "movies.db"

def get_db():
    """Функция для подключения к базе данных"""
    conn = sqlite3.connect(DATABASE_URL)
    conn.row_factory = sqlite3.Row 
    return conn

def init_db():
    """Создаём таблицы и наполняем их данными при первом запуске"""
    conn = get_db()
    cursor = conn.cursor()

    # 1. Таблица пользователей
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
    )
    """)

    # 2. Таблица фильмов (ДОБАВЛЕНЫ title_en и description)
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

    # 3. Таблица избранного
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS favorites (
        user_id INTEGER,
        movie_id INTEGER,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (movie_id) REFERENCES movies (id),
        PRIMARY KEY (user_id, movie_id)
    )
    """)
    conn.commit()

    # Наполняем базу фильмами
    cursor.execute("SELECT COUNT(*) FROM movies")
    if cursor.fetchone()[0] == 0:
        movies_data = [
            ("Дюна: Часть вторая", "Dune: Part Two", 2024, 8.2, "fantasy", "images/poster1.jpg", "Пол Атрейдес объединяется с фременами, чтобы отомстить заговорщикам, уничтожившим его семью, и предотвратить ужасное будущее."),
            ("Интерстеллар", "Interstellar", 2014, 8.6, "fantasy", "images/poster2.jpg", "Группа исследователей отправляется в путешествие сквозь червоточину, чтобы найти новый дом для человечества."),
            ("Начало", "Inception", 2010, 8.8, "fantasy", "images/poster3.jpg", "Вор, крадущий секреты из снов, получает задание внедрить идею в разум человека, что считается невозможным."),
            ("Большой куш", "Snatch", 2000, 8.8, "comedy", "images/poster4.jpg", "Криминальная комедия о краже бриллианта, подпольных боях и множестве колоритных персонажей."),
            ("Гарри Поттер и философский камень", "Harry Potter and the Sorcerer's Stone", 2001, 7.9, "fantasy", "images/poster5.jpg", "Мальчик узнает, что он волшебник, и отправляется в школу магии Хогвартс, где его ждут приключения."),
            ("Сталкер", "Stalker", 1979, 8.2, "drama", "images/poster6.jpg", "Проводник ведет двух людей через Зону к комнате, исполняющей самые сокровенные желания."),
            ("Моя собака Идиот", "My Dog Tulip", 2024, 7.5, "drama", "images/poster7.jpg", "История о невероятной дружбе между человеком и его собакой."),
            ("Великая красота", "The Great Beauty", 2013, 7.8, "drama", "images/poster8.jpg", "Журналист, разочаровавшийся в жизни, ищет красоту в шумном Риме."),
            ("Ждун", "The Wait", 2024, 7.2, "comedy", "images/poster9.jpg", "Забавная история о загадочном существе, которое просто ждет."),
            ("Шрек", "Shrek", 2001, 8.4, "cartoon", "images/poster10.jpg", "Огр отправляется в путешествие, чтобы спасти принцессу и вернуть свое болото."),
            ("Твин Пикс", "Twin Peaks", 1990, 8.8, "thriller", "images/poster11.jpg", "Агент ФБР расследует загадочное убийство девушки в маленьком городке."),
            ("Борат", "Borat", 2006, 7.4, "comedy", "images/poster12.jpg", "Казахстанский журналист отправляется в США, чтобы снять документальный фильм."),
            ("Али Джи в парламенте", "Ali G Indahouse", 2002, 7.1, "comedy", "images/poster13.jpg", "Комедия о том, как рэпер случайно попадает в парламент."),
            ("Счастливые дни", "Happy Days", 1999, 7.6, "drama", "images/poster14.jpg", "Трогательная драма о поиске счастья в повседневной жизни.")
        ]
        cursor.executemany(
            "INSERT INTO movies (title, title_en, year, rating, genre, poster, description) VALUES (?, ?, ?, ?, ?, ?, ?)",
            movies_data
        )
        conn.commit()

    conn.close()