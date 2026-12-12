// ============================================
// РЕЙТИНГ: OMDb через бэкенд, иначе рейтинг из своей БД
// ============================================
const ratingElement = document.getElementById('omdb-rating');
const votesElement = document.getElementById('omdb-votes');

async function loadRating() {
    if (!ratingElement || !votesElement) return;

    const movieTitle = window.currentMovieTitle;
    const dbRating = window.currentMovieDbRating;

    // Нет названия — только рейтинг из базы (без чужого fallback «Dune»)
    if (!movieTitle) {
        ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
        votesElement.textContent = dbRating != null ? '(из каталога)' : '(нет данных)';
        return;
    }

    try {
        const url = `/api/omdb-rating?title=${encodeURIComponent(movieTitle)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        if (!data.found || !data.imdbRating || data.imdbRating === 'N/A') {
            ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
            votesElement.textContent = dbRating != null ? '(из каталога)' : '(нет данных)';
            return;
        }

        ratingElement.textContent = data.imdbRating;
        votesElement.textContent = data.imdbVotes ? `(${data.imdbVotes} оценок)` : '';
    } catch (error) {
        console.error('Ошибка загрузки рейтинга:', error);
        ratingElement.textContent = dbRating != null ? String(dbRating) : '—';
        votesElement.textContent = dbRating != null ? '(из каталога)' : 'не удалось загрузить';
    }
}

document.addEventListener('movieDataLoaded', () => {
    loadRating();
});
