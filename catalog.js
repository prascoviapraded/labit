// ============================================
// ПОЛУЧАЕМ ВСЕ НУЖНЫЕ ЭЛЕМЕНТЫ
// ============================================
const catalogGrid = document.querySelector('.catalog-grid');
let allCards = []; // Создаём пустой массив, api.js его заполнит
const genreCheckboxes = document.querySelectorAll('.genre-filter');
const yearFromInput = document.getElementById('year-from');
const yearToInput = document.getElementById('year-to');
const ratingFromInput = document.getElementById('rating-from');
const ratingToInput = document.getElementById('rating-to');
const actorFilter = document.getElementById('actor-filter');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const sortSelect = document.getElementById('sort-select');

// ============================================
// ФИЛЬТРАЦИЯ
// ============================================
function filterCards() {
    // Защита: если api.js ещё не загрузил карточки, ничего не делаем
    if (allCards.length === 0) return;

    const selectedGenres = Array.from(genreCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);

    const yearFrom = parseInt(yearFromInput.value) || 0;
    const yearTo = parseInt(yearToInput.value) || 9999;
    const ratingFrom = parseFloat(ratingFromInput.value) || 0;
    const ratingTo = parseFloat(ratingToInput.value) || 10;
    const selectedActor = actorFilter ? actorFilter.value : '';
    const searchText = searchInput.value.trim().toLowerCase();

    let visibleCount = 0;

    allCards.forEach(card => {
        const cardGenre = card.dataset.genre;
        const cardYear = parseInt(card.dataset.year);
        const cardRating = parseFloat(card.dataset.rating);
        const cardTitle = card.dataset.title.toLowerCase();
        const cardActors = card.dataset.actors || '';

        const genreMatch = selectedGenres.length === 0 || selectedGenres.includes(cardGenre);
        const yearMatch = cardYear >= yearFrom && cardYear <= yearTo;
        const ratingMatch = cardRating >= ratingFrom && cardRating <= ratingTo;
        const actorMatch = selectedActor === '' || cardActors.includes(selectedActor);
        const searchMatch = searchText === '' || cardTitle.includes(searchText);

        if (genreMatch && yearMatch && ratingMatch && searchMatch && actorMatch) {
            card.style.display = '';
            visibleCount++;
        } else {
            card.style.display = 'none';
        }
    });

    let noResults = document.querySelector('.no-results');
    if (visibleCount === 0) {
        if (!noResults) {
            noResults = document.createElement('div');
            noResults.className = 'no-results';
            noResults.textContent = 'По вашему запросу ничего не найдено';
            catalogGrid.appendChild(noResults);
        }
        noResults.style.display = '';
    } else if (noResults) {
        noResults.style.display = 'none';
    }
}

// ============================================
// ФУНКЦИЯ СОРТИРОВКИ
// ============================================
function sortCards() {
    if (allCards.length === 0) return;

    const sortValue = sortSelect.value;
    if (sortValue === 'default') return;

    const sorted = [...allCards].sort((a, b) => {
        const aRating = parseFloat(a.dataset.rating);
        const bRating = parseFloat(b.dataset.rating);
        const aYear = parseInt(a.dataset.year);
        const bYear = parseInt(b.dataset.year);

        switch (sortValue) {
            case 'rating-desc': return bRating - aRating;
            case 'rating-asc': return aRating - bRating;
            case 'year-desc': return bYear - aYear;
            case 'year-asc': return aYear - bYear;
        }
    });

    sorted.forEach(card => catalogGrid.appendChild(card));
}

// ============================================
// ОБРАБОТЧИКИ СОБЫТИЙ
// ============================================
genreCheckboxes.forEach(cb => cb.addEventListener('change', filterCards));

let debounceTimer;
function debouncedFilter() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(filterCards, 300);
}

yearFromInput.addEventListener('input', debouncedFilter);
yearToInput.addEventListener('input', debouncedFilter);
ratingFromInput.addEventListener('input', debouncedFilter);
ratingToInput.addEventListener('input', debouncedFilter);

if (actorFilter) actorFilter.addEventListener('change', filterCards);

searchInput.addEventListener('input', debouncedFilter);
searchBtn.addEventListener('click', filterCards);

sortSelect.addEventListener('change', () => {
    sortCards();
    filterCards();
});

const resetBtn = document.querySelector('.btn-reset');
if (resetBtn) {
    resetBtn.addEventListener('click', () => {
        genreCheckboxes.forEach(cb => cb.checked = false);
        yearFromInput.value = '';
        yearToInput.value = '';
        ratingFromInput.value = '';
        ratingToInput.value = '';
        if (actorFilter) actorFilter.value = '';
        searchInput.value = '';
        sortSelect.value = 'default';
        filterCards();
        sortCards();
    });
}

// Читаем параметр ?search= из URL
const urlParams = new URLSearchParams(window.location.search);
const searchFromUrl = urlParams.get('search');

if (searchFromUrl && searchInput) {
    searchInput.value = searchFromUrl;
    setTimeout(filterCards, 500); // Ждём полсекунды, чтобы api.js успел загрузить фильмы
}

// ============================================
// ПЕРЕХВАТ СОБЫТИЯ ОТ API.JS
// ============================================
document.addEventListener('moviesLoaded', () => {
    // Как только api.js вставит карточки из базы, мы их подхватываем
    allCards = Array.from(document.querySelectorAll('.movie-card'));
    console.log('Фильтры готовы! Загружено карточек:', allCards.length);

    // Если в URL был поиск, применяем его сразу после загрузки
    if (searchFromUrl && searchInput) {
        filterCards();
    }
});