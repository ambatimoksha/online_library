let currentQueryPrefix = 'intitle:';
let ar = [];

function showSearchPanel(prefix, placeholderText) {
    currentQueryPrefix = prefix;
    $('.con').css('display', 'none');
    $('.displayy').css('display', 'block');
    $('#inp').attr('placeholder', placeholderText).focus();
    $('#result').html('');
}

$('.btn1').on('click', function () {
    showSearchPanel('intitle:', 'Enter book title...');
});

$('.btn2').on('click', function () {
    showSearchPanel('inauthor:', 'Enter author name...');
});

$('.btn3').on('click', function () {
    showSearchPanel('inpublisher:', 'Enter publisher name...');
});

$('.btn4').on('click', function () {
    showSearchPanel('subject:', 'Enter genre / subject...');
});

function runSearch() {
    const value = ($('#inp').val() || '').trim();
    const resultEl = document.getElementById('result');
    if (!value) {
        resultEl.innerHTML = '<p style="color:#d9534f;margin-top:15px;">Please enter a search term.</p>';
        return;
    }

    resultEl.innerHTML = '<p style="margin-top:15px;">Searching...</p>';

    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(currentQueryPrefix + value)}`;
    fetch(url)
        .then((res) => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        })
        .then((data) => {
            ar = [];
            if (!data.items || data.items.length === 0) {
                resultEl.innerHTML = '<p style="color:#d9534f;margin-top:15px;">No books found. Check spelling or try another keyword.</p>';
                return;
            }
            let html = '';
            for (let i = 0; i < data.items.length; i++) {
                const item = data.items[i];
                ar[i] = item.id;
                const title = (item.volumeInfo && item.volumeInfo.title) || 'Untitled';
                html += `<br><li id="${i}"><a href="/main?val=${encodeURIComponent(item.id)}">${title}</a></li>`;
            }
            resultEl.innerHTML = html;
        })
        .catch((err) => {
            resultEl.innerHTML = `<p style="color:#d9534f;margin-top:15px;">Search failed: ${err.message}</p>`;
        });
}

$('#sub').on('click', runSearch);
$('#inp').on('keypress', function (e) {
    if (e.which === 13) runSearch();
});
