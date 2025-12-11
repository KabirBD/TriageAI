module.exports = {
  initDatabase: require('./connection').initDatabase,
  getPool: require('./connection').getPool,
  query: require('./connection').query,
  closeDatabase: require('./connection').closeDatabase,
  migrate: require('./migrations').migrate,
};
