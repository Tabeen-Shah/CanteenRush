// Stops the temporary MongoDB when all tests are finished.
module.exports = async () => {
  if (globalThis.__MONGO_SERVER__) await globalThis.__MONGO_SERVER__.stop();
};
