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

app.get('/main', function (req, res) {
  const xhr = require('xmlhttprequest').XMLHttpRequest;
  const xhttp = new xhr();
  xhttp.onreadystatechange = function () {
    if (this.readyState == 4 && this.status == 200) {
      const x = this.responseText;
      res.render('index2', { data: JSON.parse(x) });
    }
  };
  xhttp.open(
    'GET',
    `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(req.query.val || '')}`,
    true
  );
  xhttp.send();
});

app.listen(port, function () {
  console.log('application running on port ' + port);
});
