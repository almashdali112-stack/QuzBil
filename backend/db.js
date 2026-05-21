const mysql = require('mysql2');
require('dotenv').config();

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'quiz_platform',
  port:     process.env.DB_PORT     || 3307,
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
  charset: 'utf8mb4'
});

// Test connection
pool.getConnection((err, connection) => {
  if (err) {
    console.error('❌ MySQL bağlantı hatası:', err.message);
    return;
  }
  console.log('✅ MySQL bağlandı — quiz_platform');
  connection.release();
});

module.exports = pool.promise();
