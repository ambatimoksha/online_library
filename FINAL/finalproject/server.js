const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const hbs = require('hbs');
const app = express();
const port = process.env.PORT || 5000;
const bodyParser = require('body-parser');

const passport = require('passport');
const passportLocal = require('passport-local').Strategy;
const cookieParser = require('cookie-parser');
const session = require('express-session');

app.use(cookieParser());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'online-library-session-secret',
    resave: false,
    saveUninitialized: false,
  })
);
app.use(passport.initialize());
app.use(passport.session());

app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

const USERS_FILE = path.join(__dirname, 'users.json');

function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), derived);
}

app.post('/signup', function (req, res) {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  if (!username || !password) {
    return res.redirect('/');
  }
  const users = loadUsers();
  if (!users[username]) {
    users[username] = hashPassword(password);
    saveUsers(users);
  }
  res.render('main', {});
});

app.use(function (req, res, next) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});

app.get('/', (req, res) => {
  res.render('login', {});
});

app.post(
  '/login',
  passport.authenticate('local', {
    successRedirect: '/login',
    failureRedirect: '/',
  })
);

passport.use(
  new passportLocal(function (username, password, done) {
    const cleanUser = (username || '').trim();
    const users = loadUsers();
    if (!cleanUser || !users[cleanUser] || !verifyPassword(password || '', users[cleanUser])) {
      return done(null, false);
    }
    return done(null, cleanUser);
  })
);

passport.serializeUser(function (user, done) {
  return done(null, user);
});

passport.deserializeUser(function (user, done) {
  return done(null, user);
});

app.get('/abcd', function (req, res) {
  res.render('main', {});
});

app.get('/login', function (req, res) {
  res.render('main', {});
});

const https = require('https');

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'LIBOFLY-OnlineLibrary/1.0' } }, (resp) => {
      let raw = '';
      resp.on('data', (chunk) => (raw += chunk));
      resp.on('end', () => {
        if (resp.statusCode >= 200 && resp.statusCode < 300) {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        } else {
          reject(new Error(`HTTP ${resp.statusCode}`));
        }
      });
    });
    req.on('error', reject);
  });
}

app.get('/api/search', async function (req, res) {
  const prefix = req.query.prefix || 'intitle:';
  const query = (req.query.q || '').trim();
  if (!query) return res.json({ items: [] });

  try {
    const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(prefix + query)}&maxResults=15`;
    const gbData = await fetchJson(gbUrl);
    return res.json({ items: gbData.items || [] });
  } catch (gbErr) {
    try {
      const olParamMap = {
        'intitle:': 'title',
        'inauthor:': 'author',
        'inpublisher:': 'publisher',
        'subject:': 'subject',
      };
      const param = olParamMap[prefix] || 'q';
      const olUrl = `https://openlibrary.org/search.json?${param}=${encodeURIComponent(query)}&limit=15`;
      const olData = await fetchJson(olUrl);
      const items = (olData.docs || []).map((doc) => ({
        id: doc.key,
        volumeInfo: {
          title: doc.title || 'Untitled',
          authors: doc.author_name || [],
          publisher: (doc.publisher && doc.publisher[0]) || '',
          publishedDate: doc.first_publish_year ? String(doc.first_publish_year) : '',
        },
      }));
      return res.json({ items });
    } catch (olErr) {
      return res.status(502).json({ error: `Search unavailable (${gbErr.message} / ${olErr.message})` });
    }
  }
});

app.get('/main', async function (req, res) {
  const val = (req.query.val || '').trim();
  if (!val) return res.redirect('/login');

  try {
    if (val.startsWith('/works/')) {
      const work = await fetchJson(`https://openlibrary.org${val}.json`);
      const desc =
        typeof work.description === 'string'
          ? work.description
          : (work.description && work.description.value) || 'No description available.';
      const coverId = work.covers && work.covers[0];
      const thumb = coverId
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
        : 'https://via.placeholder.com/180x260?text=No+Cover';
      const olLink = `https://openlibrary.org${val}`;
      return res.render('index2', {
        data: {
          volumeInfo: {
            title: work.title || 'Untitled',
            authors: (work.authors || []).map((a) => (a.author && a.author.key) || 'Author'),
            publisher: 'Open Library',
            publishedDate: work.first_publish_date || '',
            description: desc,
            categories: work.subjects ? [work.subjects[0]] : ['General'],
            previewLink: olLink,
            imageLinks: { thumbnail: thumb },
          },
          accessInfo: { webReaderLink: olLink },
        },
      });
    }

    const gbData = await fetchJson(`https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(val)}`);
    return res.render('index2', { data: gbData });
  } catch (err) {
    return res.status(502).send(`Could not load book details: ${err.message}`);
  }
});

app.listen(port, function () {
  console.log('application running on port ' + port);
});
