import env from "../../env";
import oracledb from "oracledb";
import { getValue } from "express-ctx";

if (env.deploy == "N") {
  oracledb.initOracleClient({
    libDir: "../../driver/instantclient_21_3",
  });
} else {
  oracledb.initOracleClient({
    libDir: "E:\\Websites\\AGRICOMESNODE\\APIdriver\\instantclient_23_26",
  });
}
//oracledb.initOracleClient({ libDir: "../driver/instantclient_21_5" });

oracledb.autoCommit = true;

async function withUserConnection<T>(work: (connection: oracledb.Connection) => Promise<T>): Promise<T> {
  const connection = await oracledb.getPool(getValue("user")).getConnection();
  try {
    return await work(connection);
  } finally {
    await connection.close().catch(error => console.error("Oracle connection close", error));
  }
}

type QueryOptions = oracledb.ExecuteOptions & { connection?: oracledb.Connection };

function executeQuery(sql: string, parameters?: {}): Promise<any>;
function executeQuery<T = unknown>(
  sql: string, parameters: oracledb.BindParameters, options: QueryOptions
): Promise<oracledb.Result<T>>;
async function executeQuery<T>(
  sql: string,
  parameters = {},
  { connection, ...options }: QueryOptions = {}
): Promise<oracledb.Result<T>> {
  if (connection) return connection.execute<T>(sql, parameters, { ...options, autoCommit: false });
  return withUserConnection(conn => conn.execute<T>(sql, parameters, options));
}

function executeMany(
  sql: string,
  rows: oracledb.BindParameters[],
  { connection, ...options }: oracledb.ExecuteManyOptions & { connection: oracledb.Connection }
) {
  return connection.executeMany(sql, rows, { ...options, autoCommit: false });
}

function withTransaction<T>(work: (connection: oracledb.Connection) => Promise<T>): Promise<T> {
  return withUserConnection(async connection => {
    try {
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback().catch(rollbackError => console.error("Oracle transaction rollback", rollbackError));
      throw error;
    }
  });
}

const testExecuteQuery = (query: string, parameters = {}) => {
  return new Promise<any>(async (resolve, reject) => {
    let adid = getValue("userad");
    let conn = await oracledb.getConnection(
      {
        user: getValue("userad"),
        password: getValue("userps"),
        connectString: getValue("userdb"),
      },
      function (err: any, conn: any) {
        try {
          conn.execute(query, parameters, (errors: any, results: any) => {
            if (errors) {
              reject(errors);
            } else {
              resolve(results);
            }
          });
        } catch {
          (error: any) => {
            console.log(error, "error block ran");
          };
        } finally {
          if (err) {
            reject(err);
          }
        }
      }
    );
  });
};

export default { executeQuery, executeMany, withTransaction, testExecuteQuery };
