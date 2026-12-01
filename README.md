# SkillSwap – Full-Stack Mini Project (RV University)

Student-to-student skill sharing platform.

**Stack:** HTML5 · CSS3 · JavaScript · Bootstrap 5 (CDN) · Node.js (no npm packages) · REST API · JSON-file database

## Run locally
1. Install Node.js 18+ from https://nodejs.org  (check with `node -v`)
2. Open a terminal in this folder and run:  `node server.js`   (or `npm start`)
3. Open http://localhost:3000 in your browser (internet needed for the Bootstrap CDN)

Use another port:  Windows `set PORT=4000 && node server.js` · Mac/Linux `PORT=4000 node server.js`

## Logins
- Admin: `admin@rvu.edu` / `admin123`
- Student: register from the site, or log in as admin and click "Load demo students"
  (`demo1@rvu.edu`, `demo2@rvu.edu`, `demo3@rvu.edu`, password `demo123`)

## Project structure
```
server.js        Backend: REST API, auth, matching logic, static file server
data/db.json     Database (created automatically on first run; delete it to reset)
public/
  index.html     All pages (single page app)
  app.js         Frontend logic, calls the API with fetch()
```

## API
| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | /api/register, /api/login | public | Create account / log in (returns token) |
| POST | /api/logout | any | End session |
| GET | /api/bootstrap | any | Data for the logged-in user (skills, matches, requests) |
| PUT | /api/me | student | Update profile |
| POST | /api/skills | student | Add a teach/learn skill |
| DELETE | /api/skills/:kind/:index | student | Remove a skill |
| POST | /api/requests | student | Send a learning request |
| PATCH | /api/requests/:id | mentor | Accept / reject |
| POST /api/admin/demo, DELETE /api/admin/data | admin | Load demo data / clear everything |

Passwords are hashed (scrypt) and sessions use random bearer tokens. The match score is computed on the server
(skill keyword 40 + category 25 + proficiency 15 + mode 20 = 100).
