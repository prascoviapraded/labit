// ============================================
// ЗАГРУЗКА РЕЙТИНГА ИЗ OMDb API
// ============================================
const OMDB_API_KEY = 'dd7e6915'; // Убедись, что тут твой реальный ключ!

const ratingElement = document.getElementById('omdb-rating');
const votesElement = document.getElementById('omdb-votes');

async function loadRating() {
    if (!ratingElement || !votesElement) return;

    // Ждём, пока api.js загрузит данные и передаст нам название
    const movieTitle = window.currentMovieTitle || 'Dune';

    try {
        const url = `https://www.omdbapi.com/?t=${encodeURIComponent(movieTitle)}&apikey=${OMDB_API_KEY}`;
        const response = await fetch(url);

        if (!response.ok) throw new Error(`HTTP ошибка: ${response.status}`);

        const data = await response.json();

        if (data.Response === 'False') {
            // Если фильм не найден (например, русское название), показываем прочерк
            ratingElement.textContent = '—';
            votesElement.textContent = '(нет данных)';
            return;
        }

        ratingElement.textContent = data.imdbRating || '—';
        votesElement.textContent = data.imdbVotes ? `(${data.imdbVotes} оценок)` : '';

    } catch (error) {
        console.error('Ошибка загрузки рейтинга:', error);
        ratingElement.textContent = '—';
        votesElement.textContent = 'не удалось загрузить';
    }
}

// Слушаем событие от api.js, что данные фильма загружены, и только тогда идём в OMDb
document.addEventListener('movieDataLoaded', () => {
    loadRating();
});