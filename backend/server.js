const express = require('express');
const http = require('http');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Socket.io Kurulumu
const { Server } = require('socket.io');
const io = new Server(server, {
  cors: {
    origin: '*', // Geliştirme ortamı için. Üretimde frontend URL'si ile değiştirin.
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Rotalar
app.use('/api/auth', require('./routes/auth'));
app.use('/api/quizzes', require('./routes/quiz'));
app.use('/api/game', require('./routes/game'));

// Kök rota
app.get('/', (req, res) => {
  res.send('QuizBil API Çalışıyor 🚀');
});

// Socket.io Olaylarını İçe Aktar
require('./socket/game')(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`✅ Sunucu http://localhost:${PORT} adresinde çalışıyor`);
});
