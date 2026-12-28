import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { autoSeedProducts } from './seed/autoSeedProducts.js';

const startServer = async () => {
  // Establish database connection
  await connectDB();

  // Automatically seed products from root images folder (never deletes existing data)
  await autoSeedProducts();

  // Start the Express server
  app.listen(env.PORT, () => {
    console.log(`Server running on port ${env.PORT}`);
  });
};

startServer();
