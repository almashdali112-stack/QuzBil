const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'quizbil_secret';

module.exports = (req, res, next) => {
  const header = req.headers['authorization'];
  if (!header) return res.status(401).json({ error: 'Token gereklidir.' });

  const token = header.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token formatı hatalı.' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    res.status(403).json({ error: 'Token geçersiz veya süresi dolmuş.' });
  }
};
