import dotenv from 'dotenv';
dotenv.config();

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  MONGODB_DB_NAME: (process.env.MONGODB_DB_NAME || 'nihongo_sensei').trim() || 'nihongo_sensei',
  POLY_PIZZA_API_KEY: (process.env.POLY_PIZZA_API_KEY || '').trim(),
};
