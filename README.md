# Inkwell — Blog Platform with Comments

A full-stack blog platform with user registration/login, blog post CRUD, and a comment section. Built as a learning project covering content management and user interaction.

## Tech Stack

- **Backend:** Node.js, Express, JWT (auth), bcrypt (password hashing)
- **Database:** JSON file store (file-based, zero-config, no native dependencies)
- **Frontend:** Vanilla HTML, CSS, and JavaScript (single-page app, no build step)

## Project Structure

```
.
├── server/
│   ├── server.js          # Express app entry
│   ├── db.js              # JSON file-backed data store
│   ├── middleware/auth.js # JWT authentication
│   └── routes/
│       ├── auth.js        # /api/auth/{register,login,me}
│       ├── posts.js       # /api/posts (CRUD)
│       └── comments.js    # /api/posts/:id/comments (CRUD)
├── public/
│   ├── index.html         # Single-page app shell
│   ├── styles.css         # Styling
│   └── app.js             # Frontend logic (routing, API calls)
├── package.json
├── .env.example
└── README.md
```

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment (optional)**

   Copy `.env.example` to `.env` and adjust values:

   ```
   PORT=3000
   JWT_SECRET=replace-with-a-long-random-secret
   DB_PATH=./server/data/blog.db
   ```

   The defaults work out-of-the-box; a JSON file is created on first run at `server/data/blog.json`.

3. **Start the server**

   ```bash
   npm start
   ```

   Open <http://localhost:3000> in your browser.

## REST API

All endpoints return JSON. Authenticated endpoints require a `Bearer` token in the `Authorization` header.

### Auth

| Method | Path                | Auth | Body                                                        |
| ------ | ------------------- | ---- | ----------------------------------------------------------- |
| POST   | `/api/auth/register` | no   | `{ "username", "email", "password" }`                       |
| POST   | `/api/auth/login`    | no   | `{ "identifier" (username or email), "password" }`          |
| GET    | `/api/auth/me`       | yes  | —                                                           |

### Posts

| Method | Path             | Auth | Body                        |
| ------ | ---------------- | ---- | --------------------------- |
| GET    | `/api/posts`     | no   | —                           |
| GET    | `/api/posts/:id` | no   | —                           |
| POST   | `/api/posts`     | yes  | `{ "title", "content" }`    |
| PUT    | `/api/posts/:id` | yes  | `{ "title", "content" }`    |
| DELETE | `/api/posts/:id` | yes  | —                           |

### Comments

| Method | Path                                        | Auth | Body                |
| ------ | ------------------------------------------- | ---- | ------------------- |
| GET    | `/api/posts/:postId/comments`               | no   | —                   |
| POST   | `/api/posts/:postId/comments`               | yes  | `{ "content" }`     |
| PUT    | `/api/posts/:postId/comments/:commentId`    | yes  | `{ "content" }`     |
| DELETE | `/api/posts/:postId/comments/:commentId`    | yes  | —                   |

## Features

- **Authentication:** register, login, persistent session via `localStorage` + JWT.
- **Posts:** create, read, update (author-only), delete (author-only).
- **Comments:** post, edit (author-only), delete (author-only); listing scoped to a post.
- **Validation:** input length limits, unique username/email, password hashing, ownership checks.
- **Cascading deletes:** removing a post also removes its comments (FK constraints).
- **Responsive UI:** list view, detail view, post form, auth form, toast notifications.

## Quick Walkthrough

1. Click **Register** to create an account.
2. After logging in, click **New Post** to publish.
3. Open any post to read, post a comment, or (if you authored it) edit/delete.
4. Log out from the top-right corner.

## Notes

- The default `JWT_SECRET` is intentionally insecure for development. **Always** override it in production via `.env`.
- The JSON data file lives under `server/data/blog.json`. Delete it to reset all data.
