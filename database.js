
const sqlite3 = require("sqlite3").verbose();
const fs = require("fs");
const path = require("path");

const databasePath = path.join(__dirname, "coziryde.db");
const oldUsersFile = path.join(__dirname, "users.json");

const db = new sqlite3.Database(databasePath);

// Run an SQL command that changes the database.
function run(sql, values = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, values, function(error) {
            if (error) {
                reject(error);
            } else {
                resolve({
                    lastID: this.lastID,
                    changes: this.changes
                });
            }
        });
    });
}

// Get one matching record.
function get(sql, values = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, values, function(error, row) {
            if (error) {
                reject(error);
            } else {
                resolve(row);
            }
        });
    });
}

// Get multiple matching records.
function all(sql, values = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, values, function(error, rows) {
            if (error) {
                reject(error);
            } else {
                resolve(rows);
            }
        });
    });
}

// Create the users table and move old accounts into SQLite.
async function initializeDatabase() {
    await run(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await run(`
        CREATE INDEX IF NOT EXISTS idx_users_email
        ON users(email)
    `);

    // Keep existing accounts when upgrading from users.json.
    if (fs.existsSync(oldUsersFile)) {
        const oldData = fs.readFileSync(oldUsersFile, "utf8");
        const oldUsers = JSON.parse(oldData);

        if (!Array.isArray(oldUsers)) {
            throw new Error("The old users.json file has an invalid format.");
        }

        for (const user of oldUsers) {
            if (user.id && user.name && user.email && user.password) {
                await run(
                    `INSERT OR IGNORE INTO users
                    (id, name, email, password)
                    VALUES (?, ?, ?, ?)`,
                    [
                        user.id,
                        user.name,
                        user.email.toLowerCase(),
                        user.password
                    ]
                );
            }
        }

        console.log("Existing accounts checked for database migration.");
    }

    console.log("SQLite database is ready.");
}

module.exports = {
    initializeDatabase,
    run,
    get,
    all
};
