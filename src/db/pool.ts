import sql from "mssql";
import type { Config } from "../config";

export async function createPool(config: Config): Promise<sql.ConnectionPool> {
  const pool = new sql.ConnectionPool({
    server: config.DB_SERVER,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    options: {
      encrypt: config.DB_ENCRYPT, // required for Azure SQL
      trustServerCertificate: config.DB_TRUST_SERVER_CERT, // only true for local docker
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
  });
  return pool.connect();
}
