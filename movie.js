// =============================================================================
// movie.js — рейтинг на странице фильма (movie.html)
// Подключается после api.js. Ждёт событие movieDataLoaded от api.js.
// =============================================================================

// Элементы, куда пишем цифру рейтинга и подпись с числом оценок
const ratingElement = document.getElementById('omdb-rating'); // например "8.8"
const votesElement = document.getElementById('omdb-votes');   // например "(2,100,000 оценок)"

/**
 * Загрузить рейтинг: сначала пробуем OMDb через наш бэкенд,
 * если не вышло — показываем rating из своей таблицы movies.
 * Не используем запасное название "Dune" (чтобы чужой фильм не получал рейтинг Дюны).
 */
# ОСНОВНАЯ ФУНКЦИЯ ЗАГРУЗКИ РЕЙТИНГА
# Сначала пробуем получить рейтинг IMDb через backend-прокси OMDb.
# Если внешняя служба не нашла фильм или запрос завершился ошибкой, показываем
# локальный рейтинг из SQLite. Так страница остаётся полезной без внешнего API.
async function loadRating() {
    // Если на странице нет нужных блоков — выходим молча
    if (!ratingElement || !votesElement) return;

    // api.js кладёт сюда title_en || title после загрузки фильма
    const movieTitle = window.currentMovieTitle;
    // api.js кладёт сюда movie.rating из нашей БД
    const dbRating = window.currentMovieDbRating;

    // Нет названия — OMDb бессмысленен, сразу свой рейтинг или прочерк
    if (!movieTitle) {
        ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
        votesElement.textContent = dbRating != null ? '(из каталога)' : '(нет данных)';
        return;
    }

    try {
        // Ключ OMDb только на сервере; фронт знает лишь путь нашего API
        const url = `/api/omdb-rating?title=${encodeURIComponent(movieTitle)}`;
        const response = await fetch(url);
        // Не 2xx — считаем ошибкой сети/сервера
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        // OMDb не нашёл фильм или вернул N/A
        if (!data.found || !data.imdbRating || data.imdbRating === 'N/A') {
            ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
            votesElement.textContent = dbRating != null ? '(из каталога)' : '(нет данных)';
            return;
        }

        // Успех: рейтинг и число голосов с IMDb
        ratingElement.textContent = data.imdbRating;
        votesElement.textContent = data.imdbVotes ? `(${data.imdbVotes} оценок)` : '';
    } catch (error) {
        // Сеть упала или прокси недоступен — снова fallback на свою БД
        console.error('Ошибка загрузки рейтинга:', error);
        ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
        votesElement.textContent = dbRating != null ? '(из каталога)' : 'не удалось загрузить';
    }
}

// api.js диспатчит это событие, когда movie уже в DOM и window.currentMovie* заполнены
# СОГЛАСОВАНИЕ ДВУХ СКРИПТОВ
# api.js сначала загружает карточку фильма и записывает название/локальный рейтинг
# в window.currentMovie*. Затем отправляет пользовательское событие movieDataLoaded.
# Этот обработчик ждёт событие, чтобы не запрашивать рейтинг с пустым названием.
document.addEventListener('movieDataLoaded', () => {
    loadRating();
});
