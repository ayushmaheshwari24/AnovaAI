require('dotenv').config();
const http = require('http');
const morgan = require('morgan');
const app = require('./src/app');
const ConnectDB = require('./src/db/db');
const initSocketServer = require('./src/sockets/socket-server');
require('./src/services/tockenbucket');

app.use(morgan('dev'));

const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);

ConnectDB()
  .then(() => {
    initSocketServer(httpServer);
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database connection failed:', err);
    process.exit(1);
  });