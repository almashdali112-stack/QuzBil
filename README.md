# 🎯 QuizBil — منصة اختبارات تفاعلية

<div align="center">
  <img src="https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white" />
  <img src="https://img.shields.io/badge/MySQL-00000F?style=for-the-badge&logo=mysql&logoColor=white" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" />
</div>

---

منصة اختبارات تفاعلية شبيهة بـ Kahoot تتيح إنشاء اختبارات ومشاركة المستخدمين عبر PIN فوري.

## 🚀 الميزات

- ✅ **9 أنماط لعبة** — Classic, Speed Rush, Survivor, Team Clash, Blind Buzz, Card Flip, وأكثر
- ✅ **5 أنواع أسئلة** — اختيار متعدد، صح/خطأ، إجابة قصيرة، تخمين رقمي، Word Bomb
- ✅ **Real-time** بالكامل عبر Socket.io
- ✅ **لوحة تحكم** مع إحصائيات حقيقية
- ✅ **نظام مصادقة** JWT + bcrypt

## 📦 متطلبات التشغيل

- Node.js v18+
- MySQL v8+
- npm v9+

## ⚙️ طريقة التشغيل

### 1. إعداد قاعدة البيانات
```bash
# قم بتشغيل ملف SQL لإنشاء الجداول
mysql -u root -p < database/schema.sql
```

### 2. إعداد Backend
```bash
cd backend

# نسخ ملف البيئة وتعديله
copy .env.example .env
# عدّل القيم في .env (DB_PASSWORD, JWT_SECRET)

# تثبيت المكتبات
npm install

# تشغيل السيرفر
npm run dev
```

### 3. تشغيل Frontend
```bash
# من جذر المشروع
npx serve frontend -p 5500
```

### 4. فتح التطبيق
```
http://localhost:5500
```

## 🗄️ هيكل قاعدة البيانات

| الجدول | الوصف |
|--------|-------|
| `users` | المستخدمون |
| `quizzes` | الاختبارات مع PIN فريد |
| `questions` | الأسئلة (5 أنواع) |
| `options` | خيارات الإجابة |
| `game_sessions` | جلسات اللعب |
| `players` | اللاعبون |
| `player_answers` | إجابات اللاعبين |
| `game_teams` | الفرق |
| `game_cards` | بطاقات Card Flip |

## 🛣️ API Endpoints

```
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me
PUT    /api/auth/settings

GET    /api/quizzes
POST   /api/quizzes
GET    /api/quizzes/:id
PUT    /api/quizzes/:id
DELETE /api/quizzes/:id
GET    /api/quizzes/join/:pin
GET    /api/quizzes/stats/summary

POST   /api/game/session
GET    /api/game/session/:id
GET    /api/game/history
POST   /api/game/end/:sessionId
```

## 📁 هيكل المشروع

```
quiz/
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── .env.example
│   ├── middleware/
│   ├── routes/
│   │   ├── auth.js
│   │   ├── quiz.js
│   │   └── game.js
│   └── socket/
│       └── game.js
├── frontend/
│   ├── index.html
│   ├── dashboard.html
│   ├── create-quiz.html
│   └── ...
└── database/
    └── schema.sql
```

## 🔐 ملاحظات الأمان

- **لا ترفع ملف `.env`** أبداً — يحتوي على كلمات مرور
- استخدم `.env.example` كنموذج للآخرين
- غيّر `JWT_SECRET` في الإنتاج

---

**Made with ❤️ by BilSoft**
