// ============================================
// КАТАЛОГ: фильтры в URL, серверная пагинация и поиск
// ============================================
const catalogGrid = document.querySelector('.catalog-grid');
const genreCheckboxes = document.querySelectorAll('.genre-filter');
const yearFromInput = document.getElementById('year-from');
const yearToInput = document.getElementById('year-to');
const ratingFromInput = document.getElementById('rating-from');
const ratingToInput = document.getElementById('rating-to');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const sortSelect = document.getElementById('sort-select');
const paginationEl = document.getElementById('catalog-pagination');

let currentPage = 1;
let totalPages = 1;
let debounceTimer = null;
let loading = false;

function readFiltersFromUrl() {
    const p = new URLSearchParams(window.location.search);

    if (searchInput && p.has('search')) {
        searchInput.value = p.get('search') || '';
    }
    if (sortSelect && p.has('sort')) {
        sortSelect.value = p.get('sort') || 'default';
    }
    if (yearFromInput && p.has('year_from')) yearFromInput.value = p.get('year_from');
    if (yearToInput && p.has('year_to')) yearToInput.value = p.get('year_to');
    if (ratingFromInput && p.has('rating_from')) ratingFromInput.value = p.get('rating_from');
    if (ratingToInput && p.has('rating_to')) ratingToInput.value = p.get('rating_to');

    const genres = (p.get('genre') || '').split(',').filter(Boolean);
    genreCheckboxes.forEach(cb => {
        cb.checked = genres.includes(cb.value);
    });

    currentPage = Math.max(1, parseInt(p.get('page') || '1', 10) || 1);
}

function writeFiltersToUrl() {
    const p = new URLSearchParams();

    const search = searchInput ? searchInput.value.trim() : '';
    if (search) p.set('search', search);

    const selectedGenres = Array.from(genreCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);
    if (selectedGenres.length) p.set('genre', selectedGenres.join(','));

    if (yearFromInput && yearFromInput.value.trim()) p.set('year_from', yearFromInput.value.trim());
    if (yearToInput && yearToInput.value.trim()) p.set('year_to', yearToInput.value.trim());
    if (ratingFromInput && ratingFromInput.value.trim()) p.set('rating_from', ratingFromInput.value.trim());
    if (ratingToInput && ratingToInput.value.trim()) p.set('rating_to', ratingToInput.value.trim());

    const sort = sortSelect ? sortSelect.value : 'default';
    if (sort && sort !== 'default') p.set('sort', sort);

    if (currentPage > 1) p.set('page', String(currentPage));

    const qs = p.toString();
    const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState({}, '', newUrl);
}

function buildQuery() {
    const p = new URLSearchParams();
    const search = searchInput ? searchInput.value.trim() : '';
    if (search) p.set('search', search);

    const selectedGenres = Array.from(genreCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);
    if (selectedGenres.length) p.set('genre', selectedGenres.join(','));

    if (yearFromInput && yearFromInput.value.trim()) p.set('year_from', yearFromInput.value.trim());
    if (yearToInput && yearToInput.value.trim()) p.set('year_to', yearToInput.value.trim());
    if (ratingFromInput && ratingFromInput.value.trim()) p.set('rating_from', ratingFromInput.value.trim());
    if (ratingToInput && ratingToInput.value.trim()) p.set('rating_to', ratingToInput.value.trim());

    const sort = sortSelect ? sortSelect.value : 'default';
    p.set('sort', sort || 'default');
    p.set('page', String(currentPage));
    p.set('per_page', '12');
    return p.toString();
}

function renderCards(items) {
    if (!catalogGrid) return;
    catalogGrid.textContent = '';

    if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'no-results';
        empty.textContent = 'По вашему запросу ничего не найдено';
        catalogGrid.appendChild(empty);
        return;
    }

    items.forEach(movie => {
        const card = document.createElement('article');
        card.className = 'movie-card';

        const link = document.createElement('a');
        link.href = `movie.html?id=${movie.id}`;

        const img = document.createElement('img');
        img.src = movie.poster;
        img.alt = 'Постер ' + movie.title;

        const h3 = document.createElement('h3');
        h3.textContent = movie.title;

        const year = document.createElement('p');
        year.className = 'year';
        year.textContent = movie.year != null ? String(movie.year) : '';

        const rating = document.createElement('p');
        rating.className = 'rating';
        rating.textContent = '★ ' + (movie.rating != null ? movie.rating : '—');

        link.appendChild(img);
        link.appendChild(h3);
        link.appendChild(year);
        link.appendChild(rating);
        card.appendChild(link);
        catalogGrid.appendChild(card);
    });
}

function renderPagination() {
    if (!paginationEl) return;
    paginationEl.textContent = '';
    if (totalPages <= 1) return;

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'btn-reset';
    prev.textContent = '← Назад';
    prev.disabled = currentPage <= 1;
    prev.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage -= 1;
            loadMovies();
        }
    });

    const info = document.createElement('span');
    info.style.margin = '0 12px';
    info.textContent = `Стр. ${currentPage} из ${totalPages}`;

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn-reset';
    next.textContent = 'Вперёд →';
    next.disabled = currentPage >= totalPages;
    next.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage += 1;
            loadMovies();
        }
    });

    paginationEl.appendChild(prev);
    paginationEl.appendChild(info);
    paginationEl.appendChild(next);
}

async function loadMovies() {
    if (!catalogGrid || loading) return;
    loading = true;
    writeFiltersToUrl();

    try {
        const response = await fetch('/api/movies?' + buildQuery());
        if (!response.ok) throw new Error('Ошибка загрузки');
        const data = await response.json();
        const items = Array.isArray(data) ? data : (data.items || []);
        totalPages = Array.isArray(data) ? 1 : (data.pages || 1);
        currentPage = Array.isArray(data) ? 1 : (data.page || 1);
        renderCards(items);
        renderPagination();
    } catch (error) {
        console.error('Ошибка загрузки каталога:', error);
        catalogGrid.textContent = '';
        const p = document.createElement('p');
        p.style.color = '#e74c3c';
        p.textContent = 'Не удалось загрузить фильмы. Запустите сервер.';
        catalogGrid.appendChild(p);
    } finally {
        loading = false;
    }
}

function scheduleLoad(resetPage = true) {
    if (resetPage) currentPage = 1;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(loadMovies, 300);
}

if (catalogGrid) {
    readFiltersFromUrl();

    genreCheckboxes.forEach(cb => cb.addEventListener('change', () => scheduleLoad(true)));

    if (yearFromInput) yearFromInput.addEventListener('input', () => scheduleLoad(true));
    if (yearToInput) yearToInput.addEventListener('input', () => scheduleLoad(true));
    if (ratingFromInput) ratingFromInput.addEventListener('input', () => scheduleLoad(true));
    if (ratingToInput) ratingToInput.addEventListener('input', () => scheduleLoad(true));
    if (searchInput) searchInput.addEventListener('input', () => scheduleLoad(true));
    if (searchBtn) searchBtn.addEventListener('click', () => scheduleLoad(true));
    if (sortSelect) sortSelect.addEventListener('change', () => scheduleLoad(true));

    const resetBtn = document.querySelector('.btn-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            genreCheckboxes.forEach(cb => { cb.checked = false; });
            if (yearFromInput) yearFromInput.value = '';
            if (yearToInput) yearToInput.value = '';
            if (ratingFromInput) ratingFromInput.value = '';
            if (ratingToInput) ratingToInput.value = '';
            if (searchInput) searchInput.value = '';
            if (sortSelect) sortSelect.value = 'default';
            currentPage = 1;
            window.history.replaceState({}, '', window.location.pathname);
            loadMovies();
        });
    }

    loadMovies();
}
