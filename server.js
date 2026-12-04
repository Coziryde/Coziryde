
const express = require("express");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const database = require("./database");

const app = express();
const PORT = 3000;

// Read form and JSON data.
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Manage user login sessions.
app.use(session({
    secret: process.env.SESSION_SECRET || "coziryde-local-development-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Make the website files available.
app.use(express.static(path.join(__dirname, "public")));

// Create a fresh session after successful authentication.
function startUserSession(req, userId) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) {
                return reject(error);
            }

            req.session.userId = userId;

            req.session.save(error => {
                if (error) {
                    return reject(error);
                }

                resolve();
            });
        });
    });
}

// Register a new user.
app.post("/api/register", async (req, res) => {
    try {
        const name = typeof req.body.name === "string"
            ? req.body.name.trim()
            : "";

        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Please fill in all fields."
            });
        }

        if (name.length > 80 || email.length > 254) {
            return res.status(400).json({
                message: "Name or email is too long."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                message: "Please enter a valid email address."
            });
        }

        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({
                message: "Password must be between 8 and 72 characters."
            });
        }

        const existingUser = await database.get(
            "SELECT id FROM users WHERE email = ?",
            [email]
        );

        if (existingUser) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        // Hash the password before saving it.
        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = {
            id: crypto.randomUUID(),
            name: name,
            email: email,
            password: hashedPassword
        };

        await database.run(
            `INSERT INTO users (id, name, email, password)
             VALUES (?, ?, ?, ?)`,
            [
                newUser.id,
                newUser.name,
                newUser.email,
                newUser.password
            ]
        );

        await startUserSession(req, newUser.id);

        res.status(201).json({
            message: "Account created successfully!",
            name: newUser.name
        });

    } catch (error) {
        if (error.code === "SQLITE_CONSTRAINT") {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        console.error(error);

        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// Log in an existing user.
app.post("/api/login", async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!email || !password) {
            return res.status(400).json({
                message: "Please enter your email and password."
            });
        }

        const user = await database.get(
            "SELECT * FROM users WHERE email = ?",
            [email]
        );

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        await startUserSession(req, user.id);

        res.json({
            message: "Login successful!",
            name: user.name
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// Check the current user's login status.
app.get("/api/me", async (req, res) => {
    try {
        if (!req.session.userId) {
            return res.status(401).json({
                message: "You are not logged in."
            });
        }

        const user = await database.get(
            "SELECT name, email FROM users WHERE id = ?",
            [req.session.userId]
        );

        if (!user) {
            return res.status(401).json({
                message: "User account not found."
            });
        }

        res.json(user);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Could not load your profile."
        });
    }
});

// Log out the current user.
app.post("/api/logout", (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({
                message: "Could not log out."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            message: "Logged out successfully."
        });
    });
});

// Initialize the database before starting the website.
database.initializeDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Coziryde is running at http://localhost:${PORT}`);
        });
    })
    .catch(error => {
        console.error("Database startup failed:", error);
        process.exit(1);
    });
